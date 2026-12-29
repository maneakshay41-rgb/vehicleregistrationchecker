import { NextResponse } from "next/server"
import { ipAddress } from "@vercel/functions"
import {
  LOGIN_PENDING_COOKIE,
  clearedPendingCookieOptions,
  readApprovalStatus,
  checkApprovalStatusAllowed,
  checkApprovalStatusGlobalAllowed,
} from "@/lib/login-approval"

export async function GET(request: Request) {
  const clientIp = ipAddress(request)
  if (!clientIp) {
    return NextResponse.json({ status: "pending" }, { status: 503, headers: { "cache-control": "no-store" } })
  }

  const id = readPendingCookie(request)
  if (!id) {
    return NextResponse.json({ status: "expired" }, { headers: { "cache-control": "no-store" } })
  }

  let globalAccess
  try {
    globalAccess = await checkApprovalStatusGlobalAllowed(clientIp)
  } catch {
    return NextResponse.json({ status: "pending" }, { status: 503, headers: { "cache-control": "no-store" } })
  }
  if (!globalAccess.allowed) {
    return NextResponse.json(
      { status: "pending" },
      {
        status: 429,
        headers: {
          "cache-control": "no-store",
          "retry-after": String(globalAccess.retryAfterSeconds ?? 60),
        },
      },
    )
  }

  if (!/^[a-f0-9]{64}$/i.test(id)) return expiredResponse()

  let status
  try {
    status = await readApprovalStatus(id)
  } catch {
    return NextResponse.json({ status: "pending" }, { status: 503, headers: { "cache-control": "no-store" } })
  }
  if (status === "expired") return expiredResponse()

  try {
    const access = await checkApprovalStatusAllowed(id)
    if (!access.allowed) {
      return NextResponse.json(
        { status: "pending" },
        {
          status: 429,
          headers: {
            "cache-control": "no-store",
            "retry-after": String(access.retryAfterSeconds ?? 60),
          },
        },
      )
    }
  } catch {
    return NextResponse.json({ status: "pending" }, { status: 503, headers: { "cache-control": "no-store" } })
  }

  const response = NextResponse.json(
    { status },
    { headers: { "cache-control": "no-store" } },
  )
  if (status === "rejected") {
    response.cookies.set(LOGIN_PENDING_COOKIE, "", clearedPendingCookieOptions)
  }
  return response
}

function expiredResponse(): NextResponse {
  const response = NextResponse.json(
    { status: "expired" },
    { headers: { "cache-control": "no-store" } },
  )
  response.cookies.set(LOGIN_PENDING_COOKIE, "", clearedPendingCookieOptions)
  return response
}

function readPendingCookie(request: Request): string | undefined {
  const cookie = request.headers.get("cookie")
  if (!cookie) return undefined
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=")
    if (name === LOGIN_PENDING_COOKIE) {
      try {
        return decodeURIComponent(rest.join("="))
      } catch {
        return undefined
      }
    }
  }
  return undefined
}
