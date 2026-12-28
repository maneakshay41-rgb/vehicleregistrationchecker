import { NextResponse } from "next/server"
import {
  LOGIN_PENDING_COOKIE,
  clearedPendingCookieOptions,
  readApprovalStatus,
} from "@/lib/login-approval"

export async function GET(request: Request) {
  const id = readPendingCookie(request)
  let status
  try {
    status = await readApprovalStatus(id)
  } catch {
    return NextResponse.json({ status: "pending" }, { headers: { "cache-control": "no-store" } })
  }

  const response = NextResponse.json(
    { status },
    { headers: { "cache-control": "no-store" } },
  )
  if (status === "expired" || status === "rejected") {
    response.cookies.set(LOGIN_PENDING_COOKIE, "", clearedPendingCookieOptions)
  }
  return response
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
