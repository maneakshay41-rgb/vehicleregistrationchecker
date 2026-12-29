import { Ratelimit } from "@upstash/ratelimit"
import { ipAddress } from "@vercel/functions"
import { getRedis, REDIS_KEYS } from "@/lib/redis"
import { generateNonce, generateOtp, hashOtp, timingSafeEqual } from "@/lib/password"

export const OTP_TTL_SECONDS = 10 * 60 // 10 minutes
const TICKET_TTL_SECONDS = 10 * 60
const MAX_OTP_ATTEMPTS = 5

export const RESET_TICKET_COOKIE = "rc_pwreset"

export const resetTicketCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: TICKET_TTL_SECONDS,
}

// Rate limiters. Cooldown throttles rapid resends; the cap bounds total sends
// per window; verify bounds guessing across the whole flow.
let cooldownLimiter: Ratelimit | null = null
let capLimiter: Ratelimit | null = null
let globalCooldownLimiter: Ratelimit | null = null
let globalCapLimiter: Ratelimit | null = null
let verifyLimiter: Ratelimit | null = null

function getCooldownLimiter(): Ratelimit {
  if (!cooldownLimiter) {
    cooldownLimiter = new Ratelimit({
      redis: getRedis(),
      limiter: Ratelimit.fixedWindow(1, "60 s"),
      prefix: "rl:pwreset:cooldown",
    })
  }
  return cooldownLimiter
}

function getCapLimiter(): Ratelimit {
  if (!capLimiter) {
    capLimiter = new Ratelimit({
      redis: getRedis(),
      limiter: Ratelimit.slidingWindow(5, "15 m"),
      prefix: "rl:pwreset:cap",
    })
  }
  return capLimiter
}

function getGlobalCooldownLimiter(): Ratelimit {
  if (!globalCooldownLimiter) {
    globalCooldownLimiter = new Ratelimit({
      redis: getRedis(),
      limiter: Ratelimit.fixedWindow(1, "60 s"),
      prefix: "rl:pwreset:global-cooldown",
    })
  }
  return globalCooldownLimiter
}

function getGlobalCapLimiter(): Ratelimit {
  if (!globalCapLimiter) {
    globalCapLimiter = new Ratelimit({
      redis: getRedis(),
      limiter: Ratelimit.slidingWindow(5, "15 m"),
      prefix: "rl:pwreset:global-cap",
    })
  }
  return globalCapLimiter
}

function getVerifyLimiter(): Ratelimit {
  if (!verifyLimiter) {
    verifyLimiter = new Ratelimit({
      redis: getRedis(),
      limiter: Ratelimit.slidingWindow(10, "10 m"),
      prefix: "rl:pwreset:verify",
    })
  }
  return verifyLimiter
}

interface StoredOtp {
  hash: string
  attempts: number
}

export interface SendCheck {
  allowed: boolean
  retryAfterSeconds?: number
}

// Enforces both the per-minute cooldown and the per-window cap.
export async function checkSendAllowed(identifier: string): Promise<SendCheck> {
  const cooldown = await getCooldownLimiter().limit(identifier)
  if (!cooldown.success) {
    return { allowed: false, retryAfterSeconds: retryAfter(cooldown.reset) }
  }
  const cap = await getCapLimiter().limit(identifier)
  if (!cap.success) {
    return { allowed: false, retryAfterSeconds: retryAfter(cap.reset) }
  }

  // The reset OTP and destination are shared by the staff workflow, so the
  // per-IP limits must be supplemented by destination-wide send caps.
  const globalCooldown = await getGlobalCooldownLimiter().limit("staff-reset-destination")
  if (!globalCooldown.success) {
    return { allowed: false, retryAfterSeconds: retryAfter(globalCooldown.reset) }
  }
  const globalCap = await getGlobalCapLimiter().limit("staff-reset-destination")
  if (!globalCap.success) {
    return { allowed: false, retryAfterSeconds: retryAfter(globalCap.reset) }
  }
  return { allowed: true }
}

export async function checkVerifyAllowed(identifier: string): Promise<boolean> {
  const result = await getVerifyLimiter().limit(identifier)
  return result.success
}

function retryAfter(reset: number): number {
  return Math.max(1, Math.ceil((reset - Date.now()) / 1000))
}

// Stores only the keyed hash of the OTP plus an attempt counter, with a TTL so
// it expires automatically after 10 minutes.
export async function storeOtp(otp: string): Promise<void> {
  const record: StoredOtp = { hash: await hashOtp(otp), attempts: 0 }
  await getRedis().set(REDIS_KEYS.otp, record, { ex: OTP_TTL_SECONDS })
}

// Generates a fresh OTP, persists only its hash, and returns the plaintext so
// the caller can email it. The plaintext is never stored or logged.
export async function generateAndStore(): Promise<string> {
  const otp = generateOtp()
  await storeOtp(otp)
  return otp
}

export type OtpResult = "valid" | "invalid" | "expired" | "too_many_attempts"

// Verifies a submitted OTP and atomically tracks attempts, clearing the record
// once it is consumed or exhausted.
export async function verifyOtp(otp: string): Promise<OtpResult> {
  const submittedHash = await hashOtp(otp)
  return getRedis()
    .createScript<OtpResult>(
      `local raw = redis.call('GET', KEYS[1])
if not raw then return 'expired' end
local record = cjson.decode(raw)
local ttl = redis.call('TTL', KEYS[1])
if ttl <= 0 then return 'expired' end
if record.hash == ARGV[1] then
  redis.call('DEL', KEYS[1])
  return 'valid'
end
local attempts = tonumber(record.attempts or '0') + 1
if attempts >= tonumber(ARGV[2]) then
  redis.call('DEL', KEYS[1])
  return 'too_many_attempts'
end
record.attempts = attempts
redis.call('SET', KEYS[1], cjson.encode(record), 'EX', ttl)
return 'invalid'`,
    )
    .eval([REDIS_KEYS.otp], [submittedHash, String(MAX_OTP_ATTEMPTS)])
}

// Issues a one-time reset ticket after successful OTP verification. The nonce is
// stored server-side and also placed in an HTTP-only cookie by the caller.
export async function issueResetTicket(): Promise<string> {
  const nonce = generateNonce()
  await getRedis().set(REDIS_KEYS.ticket, nonce, { ex: TICKET_TTL_SECONDS })
  return nonce
}

export async function consumeResetTicket(nonce: string | undefined): Promise<boolean> {
  if (!nonce) return false
  const redis = getRedis()
  const stored = await redis.get<string>(REDIS_KEYS.ticket)
  if (!stored || !timingSafeEqual(stored, nonce)) return false
  await redis.del(REDIS_KEYS.ticket)
  return true
}

export function getIdentifier(request: Request): string | null {
  const ip = ipAddress(request)
  return ip ? `staff:${ip}` : null
}

export function isTrustedResetOrigin(request: Request): boolean {
  const originHeader = request.headers.get("origin")
  if (!originHeader) return false

  let origin: string
  try {
    const parsed = new URL(originHeader)
    if (parsed.origin !== originHeader || (parsed.protocol !== "https:" && parsed.hostname !== "localhost")) {
      return false
    }
    origin = parsed.origin
  } catch {
    return false
  }

  const configuredOrigins = [
    process.env.APP_BASE_URL,
    process.env.VERCEL_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]
    .filter((value): value is string => Boolean(value))
    .map((value) => {
      try {
        const candidate = value.startsWith("http://") || value.startsWith("https://") ? value : `https://${value}`
        return new URL(candidate).origin
      } catch {
        return null
      }
    })
    .filter((value): value is string => value !== null)

  if (process.env.NODE_ENV !== "production") {
    configuredOrigins.push("http://localhost:3000", "https://localhost:3000")
  }

  return configuredOrigins.includes(origin)
}
