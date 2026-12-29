import type { StaffViewV2Data } from "./vehicle-types"

/** Reads the first present, non-empty scalar value among the provided keys. */
function pick(source: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = source[key]
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      const text = String(value).trim()
      if (text !== "") return text
    }
  }
  return ""
}

function getVehicleNode(payload: unknown): Record<string, unknown> | null {
  if (!payload || typeof payload !== "object") return null
  const data = (payload as Record<string, unknown>)["data"]
  return data && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null
}

/** True when the V2 provider reported success and returned a data object. */
export function isRcV2Success(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false
  const status = (payload as Record<string, unknown>)["status"]
  if (status && typeof status === "object") {
    const s = status as Record<string, unknown>
    if (String(s.type ?? "").toLowerCase() === "error") return false
    const code = Number(s.code)
    if (Number.isFinite(code) && code !== 200) return false
  }
  return getVehicleNode(payload) !== null
}

/**
 * Returns a short, browser-safe provider error message (e.g. "No record
 * found"). Credential, token, auth and IP-whitelisting diagnostics are never
 * surfaced to the browser — callers log those server-side instead.
 */
export function getSafeRcV2ErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null
  const root = payload as Record<string, unknown>
  const status = root["status"]
  const raw =
    typeof root["message"] === "string"
      ? root["message"]
      : status && typeof status === "object"
        ? (status as Record<string, unknown>)["message"]
        : undefined
  if (typeof raw !== "string") return null
  const message = raw.replace(/\s+/g, " ").trim()
  if (message === "" || message.length > 160) return null
  if (/ip|whitelist|auth|api[_\s-]?key|token|credential|unauthori[sz]ed|forbidden|access denied/i.test(message)) {
    return null
  }
  return message
}

export interface ParsedRcV2 {
  rcNumber: string
  staffView: StaffViewV2Data
}

/** Maps the V2 provider response to the RC number used for logging and the browser-safe Staff View. */
export function parseRcV2Response(payload: unknown): ParsedRcV2 | null {
  const data = getVehicleNode(payload)
  if (!data) return null

  const rcNumber = pick(data, "regNo", "reg_no", "registrationNumber", "registration_number", "rc_number")
  if (!rcNumber) return null

  return {
    rcNumber,
    staffView: {
      status: pick(data, "status", "rc_status"),
      vehicle_class: pick(data, "vehicleClass", "vehicle_class", "vehicle_category_description"),
    },
  }
}
