import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { SESSION_COOKIE, parseSessionToken } from "@/lib/auth"
import { getSafeRcV2ErrorMessage, isRcV2Success, parseRcV2Response } from "@/lib/parse-rc-v2"
import { logRcLookupV2 } from "@/lib/rc-log-v2"
import { getSessionEpoch } from "@/lib/redis"
import type { RcLookupV2Response } from "@/lib/vehicle-types"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// V2 runs against the provider's UAT environment. V2_API_BASE_URL can point at
// the production base later, but production deployments refuse V2 calls until
// that switch is approved.
const V2_UAT_BASE_URL = "https://javabackend.idspay.in/api/v1/uat"
const V2_RC_PRO_PATH = "/srv3/rc-pro"

function resolveApiUrl(): string {
  const base = (process.env.V2_API_BASE_URL ?? "").trim().replace(/\/+$/, "")
  if (base === "") return `${V2_UAT_BASE_URL}${V2_RC_PRO_PATH}`
  return base.endsWith(V2_RC_PRO_PATH) ? base : `${base}${V2_RC_PRO_PATH}`
}

function jsonError(message: string, status: number) {
  return NextResponse.json<RcLookupV2Response>({ ok: false, error: message }, { status })
}

async function hasValidSession(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  const session = await parseSessionToken(token)
  if (!session) return false
  try {
    return session.sv === (await getSessionEpoch())
  } catch {
    // Match the proxy: an unreachable Redis must not lock staff out.
    return true
  }
}

export async function POST(request: Request) {
  if (process.env.VERCEL_ENV === "production") {
    return jsonError("V2 RC Lookup is not enabled in production yet.", 403)
  }

  if (!(await hasValidSession())) {
    return jsonError("You must be signed in to use V2 RC Lookup.", 401)
  }

  const apiUrl = resolveApiUrl()
  const apiId = process.env.V2_API_ID
  const apiKey = process.env.V2_API_KEY
  const tokenId = process.env.V2_TOKEN_ID

  if (!apiId || !apiKey || !tokenId) {
    return jsonError("V2 vehicle lookup service is not configured.", 500)
  }

  let vehicleNumber = ""
  try {
    const body = (await request.json()) as { vehicleNumber?: unknown }
    vehicleNumber = String(body?.vehicleNumber ?? "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "")
  } catch {
    return jsonError("Invalid request body.", 400)
  }

  if (!/^[A-Z0-9]{6,12}$/.test(vehicleNumber)) {
    return jsonError("Please enter a valid vehicle registration number.", 400)
  }

  let providerResponse: Response
  try {
    providerResponse = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        api_id: apiId,
        api_key: apiKey,
        token_id: tokenId,
        vehicle_num: vehicleNumber,
      }),
      cache: "no-store",
    })
  } catch {
    return jsonError("Unable to reach the vehicle lookup service. Please try again.", 502)
  }

  let payload: unknown
  try {
    payload = await providerResponse.json()
  } catch {
    if (!providerResponse.ok) {
      return jsonError("The vehicle lookup service returned an error. Please try again.", 502)
    }
    return jsonError("Received an unreadable response from the lookup service.", 502)
  }

  if (!providerResponse.ok) {
    // Provider diagnostics stay in server logs and are never sent to the browser.
    console.error(
      `V2 RC lookup provider HTTP ${providerResponse.status}: ${JSON.stringify(payload).slice(0, 500)}`,
    )
    return jsonError("The vehicle lookup service returned an error. Please try again.", 502)
  }

  if (!isRcV2Success(payload)) {
    const providerMessage = getSafeRcV2ErrorMessage(payload)
    if (providerMessage) {
      return jsonError(providerMessage, 404)
    }
    console.error(
      `V2 RC lookup returned an unsuccessful response: ${JSON.stringify(payload).slice(0, 500)}`,
    )
    return jsonError("No vehicle details found for that registration number.", 404)
  }

  const parsed = parseRcV2Response(payload)
  if (!parsed) {
    return jsonError("No vehicle details found for that registration number.", 404)
  }

  // Store the complete original V2 response server-side, tagged api_version = 'V2'.
  await logRcLookupV2({ rcNumber: parsed.rcNumber, payload })

  return NextResponse.json<RcLookupV2Response>({ ok: true, data: parsed.staffView })
}
