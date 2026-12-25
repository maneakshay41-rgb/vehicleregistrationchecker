import "server-only"

import { persistRcLookupOnce } from "@/lib/rc-log-common"

interface LogRcLookupArgs {
  rcNumber: string
  // The complete, original, unmodified QuickeKYC API response. Stored as jsonb
  // so no fields are lost. This must never be synthetic/demo Staff View data.
  payload: unknown
}

/** Reads the first present, non-empty value among the provided keys. */
function pick(source: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = source[key]
    if (value !== null && value !== undefined && String(value).trim() !== "") {
      return String(value).trim()
    }
  }
  return null
}

/**
 * Navigates the raw QuickeKYC response to the object that holds the vehicle
 * fields. Mirrors the navigation in parse-rc.ts (payload.data / result, then a
 * nested .data) so the extracted columns match the real provider shape.
 */
function getVehicleNode(payload: unknown): Record<string, unknown> | null {
  if (!payload || typeof payload !== "object") return null
  const root = payload as Record<string, unknown>

  const dataCandidate =
    (root["data"] as Record<string, unknown> | undefined) ??
    (root["result"] as Record<string, unknown> | undefined)

  if (!dataCandidate || typeof dataCandidate !== "object") return null

  const nested = dataCandidate["data"]
  return (nested && typeof nested === "object" ? nested : dataCandidate) as Record<string, unknown>
}

/**
 * Extracts the flat, human-readable columns from the raw response. Values are
 * intentionally UNMASKED (e.g. full mobile number): this row lives only in the
 * server-side rc_lookup_data table; never return this unmasked value to staff.
 * is the operator's system-of-record copy of the original API data.
 */
function extractColumns(payload: unknown) {
  const data = getVehicleNode(payload)
  if (!data) return {}

  return {
    vehicle_number: pick(data, "rc_number", "registration_number", "reg_no"),
    registration_date: pick(data, "registration_date", "reg_date"),
    owner_name: pick(data, "owner_name", "owner", "name"),
    mobile_number: pick(data, "mobile_number", "mobile", "mobile_no", "phone", "phone_number"),
    rto: pick(data, "rto_code", "rto_cd", "office_code", "registered_at", "rto", "registered_rto"),
    maker: pick(data, "maker_description", "maker", "manufacturer"),
    model: pick(data, "maker_model", "model", "vehicle_model"),
    variant: pick(data, "variant", "vehicle_variant"),
    fuel: pick(data, "fuel_type", "fuel"),
    insurance_company: pick(data, "insurance_company", "insurer", "insurance_name"),
    insurance_valid_upto: pick(data, "insurance_upto", "insurance_expiry", "insurance_valid_upto"),
    pucc_valid_upto: pick(data, "pucc_upto", "pucc_valid_upto", "puc_upto"),
    vehicle_class: pick(data, "vehicle_category_description"),
  }
}

// Persists the complete original response server-side, once per RC and API version.
export async function logRcLookup({ rcNumber, payload }: LogRcLookupArgs): Promise<void> {
  await persistRcLookupOnce({
    rcNumber,
    version: "V1",
    payload,
    columns: extractColumns(payload),
  })
}
