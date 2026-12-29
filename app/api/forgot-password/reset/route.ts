import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { SESSION_COOKIE } from "@/lib/auth"
import { hashPassword } from "@/lib/password"
import { replacePasswordWithResetTicket } from "@/lib/redis"
import { isTrustedResetOrigin, RESET_TICKET_COOKIE, resetTicketCookieOptions } from "@/lib/reset"

const MIN_PASSWORD_LENGTH = 8

export async function POST(request: Request) {
  if (!isTrustedResetOrigin(request)) {
    return NextResponse.json({ ok: false, error: "Invalid request origin." }, { status: 403 })
  }

  if (!process.env.SESSION_SECRET) {
    return NextResponse.json({ ok: false, error: "Not configured." }, { status: 500 })
  }

  let password = ""
  let confirm = ""
  try {
    const body = (await request.json()) as { password?: unknown; confirmPassword?: unknown }
    password = typeof body.password === "string" ? body.password : ""
    confirm = typeof body.confirmPassword === "string" ? body.confirmPassword : ""
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 })
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { ok: false, error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` },
      { status: 400 },
    )
  }
  if (password !== confirm) {
    return NextResponse.json({ ok: false, error: "Passwords do not match." }, { status: 400 })
  }

  const cookieStore = await cookies()
  const ticket = cookieStore.get(RESET_TICKET_COOKIE)?.value

  if (!ticket) {
    return NextResponse.json(
      { ok: false, error: "Your reset session has expired. Please start again." },
      { status: 401 },
    )
  }

  try {
    // Validate and consume the ticket while replacing the credential and
    // revoking prior sessions and approvals in one Redis operation.
    const newEpoch = await replacePasswordWithResetTicket(ticket, await hashPassword(password))
    if (newEpoch === 0) {
      return NextResponse.json(
        { ok: false, error: "Your reset session has expired. Please start again." },
        { status: 401 },
      )
    }

    const response = NextResponse.json({ ok: true })
    // Clear the current session and the one-time reset ticket.
    response.cookies.set(SESSION_COOKIE, "", { ...resetTicketCookieOptions, maxAge: 0, httpOnly: true })
    response.cookies.set(RESET_TICKET_COOKIE, "", { ...resetTicketCookieOptions, maxAge: 0 })
    return response
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not reset the password. Please try again." },
      { status: 503 },
    )
  }
}
