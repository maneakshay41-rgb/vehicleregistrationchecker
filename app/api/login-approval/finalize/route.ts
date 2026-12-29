import { NextResponse } from "next/server"
import { createSessionToken, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth"
import { getSessionEpoch } from "@/lib/redis"
import {
  clearedPendingCookieOptions,
  finalizeApproved,
  LOGIN_PENDING_COOKIE,
} from "@/lib/login-approval"

export async function POST(request: Request) {
  const origin = request.headers.get("origin")
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ ok: false, error: "Invalid request origin." }, { status: 403 })
  }

  const id = readPendingCookie(request)
  if (!id) {
    return NextResponse.json({ ok: false, error: "Approval request expired." }, { status: 401 })
  }

  let epoch: number
  try {
    epoch = await getSessionEpoch()
  } catch {
    return NextResponse.json({ ok: false, error: "Unable to complete sign in." }, { status: 503 })
  }

  let email: string | null
  try {
    email = await finalizeApproved(id)
  } catch {
    return NextResponse.json({ ok: false, error: "Unable to complete sign in." }, { status: 503 })
  }

  if (!email) {
    const response = NextResponse.json(
      { ok: false, error: "Approval is no longer available." },
      { status: 409 },
    )
    response.cookies.set(LOGIN_PENDING_COOKIE, "", clearedPendingCookieOptions)
    return response
  }

  try {
    const token = await createSessionToken(email, epoch)
    const response = NextResponse.json({ ok: true })
    response.cookies.set(LOGIN_PENDING_COOKIE, "", clearedPendingCookieOptions)
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions)
    return response
  } catch {
    return NextResponse.json({ ok: false, error: "Unable to complete sign in." }, { status: 503 })
  }
}

function readPendingCookie(request: Request): string | undefined {
  const cookie = request.headers.get("cookie")
  if (!cookie) return undefined
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=")
    if (name === LOGIN_PENDING_COOKIE) return decodeURIComponent(rest.join("="))
  }
  return undefined
}
