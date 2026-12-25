import "server-only"

import { persistRcLookupOnce } from "@/lib/rc-log-common"

interface LogRcLookupV2Args {
  rcNumber: string
  // The complete, original, unmodified V2 API response, stored as jsonb.
  payload: unknown
}

/** Reads the first present, non-empty scalar value among the provided keys. */
function pick(source: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = source[key]
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      const text = String(value).trim()
      if (text !== "") return text
    }
  }
  return null
}

function getVehicleNode(payload: unknown): Record<string, unknown> | null {
  if (!payload || typeof payload !== "object") return null
  const data = (payload as Record<string, unknown>)["data"]
  return data && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null
}

/**
 * Extracts the flat columns shared with the V1 rows from the V2 response.
 * Values are intentionally UNMASKED: keep them server-side and never return
 * this row or the raw response to the browser.
 */
function extractV2Columns(payload: unknown) {
  const data = getVehicleNode(payload)
  if (!data) return {}

  return {
    vehicle_number: pick(data, "regNo", "reg_no", "registration_number"),
    registration_date: pick(data, "regDate", "reg_date"),
    owner_name: pick(data, "owner", "owner_name"),
    mobile_number: pick(data, "mobileNumber", "mobile_number"),
    rto: pick(data, "regAuthority", "rto"),
    maker: pick(data, "vehicleManufacturerName", "maker"),
    model: pick(data, "model", "maker_model"),
    fuel: pick(data, "type", "fuel"),
    insurance_company: pick(data, "vehicleInsuranceCompanyName", "insurance_company"),
    insurance_valid_upto: pick(data, "vehicleInsuranceUpto", "insurance_upto"),
    vehicle_class: pick(data, "vehicleClass", "vehicle_category_description"),
  }
}

// Persists the complete original response server-side, once per RC and API version.
export async function logRcLookupV2({ rcNumber, payload }: LogRcLookupV2Args): Promise<void> {
  await persistRcLookupOnce({
    rcNumber,
    version: "V2",
    payload,
    columns: extractV2Columns(payload),
  })
}
