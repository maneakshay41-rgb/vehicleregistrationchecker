import { NextResponse } from "next/server"
import { ipAddress } from "@vercel/functions"
import { checkApprovalActionAllowed, resolveApproval } from "@/lib/login-approval"

export async function GET(request: Request) {
  const url = new URL(request.url)
  const id = url.searchParams.get("id") ?? ""
  const token = url.searchParams.get("token") ?? ""
  const decision = url.searchParams.get("decision")

  if (!id || !token || (decision !== "approve" && decision !== "reject")) {
    return htmlPage("Invalid request", "This approval link is malformed.")
  }

  return htmlPage(
    "Review login approval",
    "Choose an action below. Opening this link does not approve or reject the login.",
    { id, token },
  )
}

export async function POST(request: Request) {
  let id = ""
  let token = ""
  let decision: "approve" | "reject" | null = null
  try {
    const form = await request.formData()
    id = String(form.get("id") ?? "")
    token = String(form.get("token") ?? "")
    const value = form.get("decision")
    decision = value === "approve" || value === "reject" ? value : null
  } catch {
    return htmlPage("Invalid request", "This approval request is malformed.")
  }

  if (!/^[a-f0-9]{64}$/i.test(id) || !/^[a-f0-9]{64}$/i.test(token) || !decision) {
    return htmlPage("Invalid request", "This approval request is malformed.")
  }

  const clientIp = ipAddress(request)
  if (!clientIp) {
    return htmlPage("Temporarily unavailable", "Please try again in a moment.")
  }

  let result
  try {
    const access = await checkApprovalActionAllowed(id, clientIp)
    if (!access.allowed) {
      return htmlPage("Too many attempts", "This link has received too many attempts. Please wait before trying again.")
    }
    result = await resolveApproval(id, token, decision)
  } catch {
    return htmlPage("Something went wrong", "Please try again in a moment.")
  }

  if (result === "approved") {
    return htmlPage("Login approved", "The staff member can now continue to the dashboard.")
  }
  if (result === "rejected") {
    return htmlPage("Login rejected", "The login attempt has been blocked.")
  }
  if (result === "already") {
    return htmlPage("Already processed", "This login request has already been approved or rejected.")
  }
  if (result === "expired") {
    return htmlPage("Link expired", "This approval request has expired. Ask the staff member to sign in again.")
  }
  return htmlPage("Invalid link", "This approval link is invalid.")
}

function htmlPage(
  title: string,
  message: string,
  capability?: { id: string; token: string },
): NextResponse {
  const forms = capability
    ? `<form method="post" action="/api/login-approval/action" style="display:flex;gap:12px;margin-top:24px">
        <input type="hidden" name="id" value="${escapeHtml(capability.id)}" />
        <input type="hidden" name="token" value="${escapeHtml(capability.token)}" />
        <button name="decision" value="approve" style="flex:1;background:#166534;color:#fff;border:0;border-radius:8px;padding:12px;font-weight:600">Approve</button>
        <button name="decision" value="reject" style="flex:1;background:#991b1b;color:#fff;border:0;border-radius:8px;padding:12px;font-weight:600">Reject</button>
      </form>`
    : ""
  const body = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="robots" content="noindex" /><title>${title}</title></head>
  <body style="margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f4f5;display:flex;min-height:100vh;align-items:center;justify-content:center">
    <main style="max-width:420px;margin:24px;padding:32px;background:#fff;border-radius:14px;box-shadow:0 1px 3px rgba(0,0,0,.1);text-align:center">
      <h1 style="font-size:20px;margin:0 0 12px;color:#111">${title}</h1>
      <p style="font-size:14px;line-height:1.6;color:#555;margin:0">${message}</p>${forms}
    </main>
  </body>
</html>`
  return new NextResponse(body, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  })
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }
    return entities[character]!
  })
}
