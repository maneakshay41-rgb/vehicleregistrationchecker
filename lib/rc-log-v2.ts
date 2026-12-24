import "server-only"

import { getSupabaseAdmin } from "@/lib/supabase-admin"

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
 * Values are intentionally UNMASKED: this row lives only in the server-side,
 * RLS-locked rc_lookup_data table that staff cannot read.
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

// Persists a single V2 RC lookup in the existing rc_lookup_data table tagged
// api_version = 'V2'. Runs server-side and never throws, so a database failure
// can never affect the user-facing response or leak raw data to the browser.
export async function logRcLookupV2({ rcNumber, payload }: LogRcLookupV2Args): Promise<void> {
  const supabase = getSupabaseAdmin()
  if (!supabase) {
    console.log("[v0] V2 RC logging skipped: Supabase server credentials are not configured")
    return
  }

  try {
    const { error } = await supabase.from("rc_lookup_data").insert({
      rc_number: rcNumber,
      api_version: "V2",
      ...extractV2Columns(payload),
      // Complete original response kept intact as the backup of record.
      api_response: payload,
    })

    if (error) {
      console.log(`[v0] V2 RC logging failed to insert row: ${error.message}`)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error"
    console.log(`[v0] V2 RC logging threw an unexpected error: ${message}`)
  }
}
