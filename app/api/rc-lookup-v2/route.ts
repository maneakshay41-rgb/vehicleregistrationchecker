import { NextResponse } from "next/server"
import { getSafeRcV2ErrorMessage, isRcV2Success, parseRcV2Response } from "@/lib/parse-rc-v2"
import { checkRcLookupRateLimit } from "@/lib/rc-lookup-rate-limit"
import { getValidRcLookupSession } from "@/lib/rc-lookup-session"
import { logRcLookupV2 } from "@/lib/rc-log-v2"
import type { RcLookupV2Response } from "@/lib/vehicle-types"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const V2_UAT_BASE_URL = "https://javabackend.idspay.in/api/v1/uat"
const V2_PRODUCTION_URL = "https://javabackend.idspay.in/api/v1/prod/srv3/rc-pro"
const V2_RC_PRO_PATH = "/srv3/rc-pro"

function resolveApiUrl(): string | null {
  const base = (process.env.V2_API_BASE_URL ?? "").trim().replace(/\/+$/, "")
  const configuredUrl = base
    ? base.endsWith(V2_RC_PRO_PATH)
      ? base
      : `${base}${V2_RC_PRO_PATH}`
    : null

  if (process.env.VERCEL_ENV === "production") {
    return configuredUrl === V2_PRODUCTION_URL ? configuredUrl : null
  }
  return configuredUrl ?? `${V2_UAT_BASE_URL}${V2_RC_PRO_PATH}`
}

function jsonError(message: string, status: number, retryAfterSeconds?: number) {
  return NextResponse.json<RcLookupV2Response>(
    { ok: false, error: message },
    {
      status,
      headers: retryAfterSeconds ? { "Retry-After": String(retryAfterSeconds) } : undefined,
    },
  )
}

export async function POST(request: Request) {
  const session = await getValidRcLookupSession()
  if (!session) {
    return jsonError("You must be signed in to use V2 RC Lookup.", 401)
  }

  const rateLimit = await checkRcLookupRateLimit(session.sub)
  if (!rateLimit.allowed) {
    if (rateLimit.reason === "rate-limited") {
      return jsonError("Too many lookups. Please try again shortly.", 429, rateLimit.retryAfterSeconds)
    }
    return jsonError("Lookup is temporarily unavailable. Please try again shortly.", 503)
  }

  const apiId = process.env.V2_API_ID
  const apiKey = process.env.V2_API_KEY
  const tokenId = process.env.V2_TOKEN_ID

  if (!apiId || !apiKey || !tokenId) {
    return jsonError("V2 vehicle lookup service is not configured.", 500)
  }

  const apiUrl = resolveApiUrl()
  if (!apiUrl) {
    return jsonError("V2 vehicle lookup service is not configured for this environment.", 503)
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
    // Keep provider response bodies out of logs; an upstream error could echo credentials.
    console.error(`V2 RC lookup provider HTTP ${providerResponse.status}`)
    return jsonError("The vehicle lookup service returned an error. Please try again.", 502)
  }

  if (!isRcV2Success(payload)) {
    const providerMessage = getSafeRcV2ErrorMessage(payload)
    if (providerMessage) {
      return jsonError(providerMessage, 404)
    }
    console.error("V2 RC lookup returned an unsuccessful provider response")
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
