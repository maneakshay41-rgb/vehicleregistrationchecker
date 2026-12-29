import "server-only"

import { cookies } from "next/headers"
import { SESSION_COOKIE, parseSessionToken } from "@/lib/auth"
import { getSessionEpoch } from "@/lib/redis"

export interface RcLookupSession {
  sub: string
}

export async function getValidRcLookupSession(): Promise<RcLookupSession | null> {
  try {
    const token = (await cookies()).get(SESSION_COOKIE)?.value
    const session = await parseSessionToken(token)
    if (!session || typeof session.sub !== "string" || !session.sub.trim()) return null

    const currentEpoch = await getSessionEpoch()
    if (session.sv !== currentEpoch) return null

    return { sub: session.sub }
  } catch {
    console.error("[v0] RC lookup session validation unavailable")
    return null
  }
}
