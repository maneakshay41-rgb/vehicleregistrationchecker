import "server-only"

import { createHash } from "node:crypto"
import { Ratelimit } from "@upstash/ratelimit"
import { getRedis } from "@/lib/redis"

export type RcLookupRateLimitResult =
  | { allowed: true }
  | { allowed: false; reason: "rate-limited"; retryAfterSeconds: number }
  | { allowed: false; reason: "unavailable" }

let lookupLimiter: Ratelimit | null = null

function getLookupLimiter(): Ratelimit {
  if (!lookupLimiter) {
    lookupLimiter = new Ratelimit({
      redis: getRedis(),
      limiter: Ratelimit.slidingWindow(30, "60 s"),
      prefix: "rl:rc-lookup:staff",
    })
  }
  return lookupLimiter
}

export async function checkRcLookupRateLimit(subject: string): Promise<RcLookupRateLimitResult> {
  const identifier = createHash("sha256").update(subject.trim().toLowerCase()).digest("hex")

  try {
    const result = await getLookupLimiter().limit(identifier)
    if (result.success) return { allowed: true }

    return {
      allowed: false,
      reason: "rate-limited",
      retryAfterSeconds: Math.max(1, Math.ceil((result.reset - Date.now()) / 1000)),
    }
  } catch {
    console.error("[v0] RC lookup rate limiter unavailable")
    return { allowed: false, reason: "unavailable" }
  }
}
