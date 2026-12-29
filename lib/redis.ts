import { Redis } from "@upstash/redis"

// Single shared Upstash Redis client. Uses the KV_REST_API_* variables provided
// by the Upstash integration. Server-only — never import this into client code.
let client: Redis | null = null

export function getRedis(): Redis {
  if (client) return client

  const url = process.env.KV_REST_API_URL
  const token = process.env.KV_REST_API_TOKEN
  if (!url || !token) {
    throw new Error("Upstash Redis is not configured (KV_REST_API_URL / KV_REST_API_TOKEN missing).")
  }

  client = new Redis({ url, token })
  return client
}

// Redis keys used by the auth/reset system.
export const REDIS_KEYS = {
  passwordHash: "staff:password_hash",
  sessionEpoch: "staff:session_epoch",
  otp: "pwreset:otp",
  ticket: "pwreset:ticket",
} as const

// Read the password hash and epoch together so login approvals can be bound to
// the exact credential version that was checked.
export async function getCredentialSnapshot(): Promise<{ passwordHash: string | null; epoch: number }> {
  const [passwordHash, epochValue] = await getRedis()
    .createScript<[string, string]>(
      `return {redis.call('GET', KEYS[1]) or '', redis.call('GET', KEYS[2]) or '0'}`,
    )
    .eval([REDIS_KEYS.passwordHash, REDIS_KEYS.sessionEpoch], [])
  const epoch = Number.parseInt(epochValue, 10)
  if (!Number.isFinite(epoch)) throw new Error("Invalid staff credential epoch.")
  return { passwordHash: passwordHash || null, epoch }
}

// Password replacement and epoch advancement are atomic. Every pending
// approval from the prior epoch becomes unusable at the same instant.
export async function replacePasswordAndBumpEpoch(passwordHash: string): Promise<number> {
  return getRedis()
    .createScript<number>(
      `local epoch = tonumber(redis.call('GET', KEYS[2]) or '0') + 1
redis.call('SET', KEYS[1], ARGV[1])
redis.call('SET', KEYS[2], tostring(epoch))
return epoch`,
    )
    .eval([REDIS_KEYS.passwordHash, REDIS_KEYS.sessionEpoch], [passwordHash])
}

// Validates and consumes a reset ticket while replacing the password and
// advancing the session epoch in one atomic operation. A ticket can authorize
// at most one successful password change, even under concurrent requests.
export async function replacePasswordWithResetTicket(
  ticket: string,
  passwordHash: string,
  ): Promise<number> {
  return getRedis()
    .createScript<number>(
      `if redis.call('GET', KEYS[3]) ~= ARGV[1] then return 0 end
local epoch = tonumber(redis.call('GET', KEYS[2]) or '0') + 1
redis.call('SET', KEYS[1], ARGV[2])
redis.call('SET', KEYS[2], tostring(epoch))
redis.call('DEL', KEYS[3])
return epoch`,
    )
    .eval(
      [REDIS_KEYS.passwordHash, REDIS_KEYS.sessionEpoch, REDIS_KEYS.ticket],
      [ticket, passwordHash],
    )
}

export async function getSessionEpoch(): Promise<number> {
  const value = await getRedis().get<number | string>(REDIS_KEYS.sessionEpoch)
  if (value === null || value === undefined) return 0
  const parsed = typeof value === "number" ? value : Number.parseInt(value, 10)
  if (!Number.isFinite(parsed)) throw new Error("Invalid staff credential epoch.")
  return parsed
}
