import "server-only"

import { getSupabaseAdmin } from "@/lib/supabase-admin"

interface PersistRcLookupOnceArgs {
  rcNumber: string
  version: "V1" | "V2"
  payload: unknown
  columns: Record<string, string | null | undefined>
}

/** Persists one original provider payload per normalized plate and API version. */
export async function persistRcLookupOnce({
  rcNumber,
  version,
  payload,
  columns,
}: PersistRcLookupOnceArgs): Promise<void> {
  const normalized = rcNumber.trim().toUpperCase().replace(/\s+/g, "")
  if (!/^[A-Z0-9]{6,12}$/.test(normalized)) {
    console.error(`[v0] ${version} RC logging skipped: invalid registration number`)
    return
  }

  let supabase: ReturnType<typeof getSupabaseAdmin>
  try {
    supabase = getSupabaseAdmin()
  } catch {
    console.error(`[v0] ${version} RC logging skipped: Supabase admin client unavailable`)
    return
  }

  if (!supabase) {
    console.error(`[v0] ${version} RC logging skipped: Supabase is not configured`)
    return
  }

  const record = {
    rc_number: normalized,
    api_version: version,
    ...columns,
    api_response: payload,
  }

  try {
    const { data, error } = await supabase.rpc("persist_rc_lookup_once", {
      p_api_version: version,
      p_rc_number: normalized,
      p_record: record,
    })

    if (error) {
      console.error(`[v0] ${version} RC logging failed to persist: ${error.message}`)
      return
    }

    if (data === false) {
      console.info(`[v0] ${version} RC logging skipped: record already exists`)
      return
    }

    if (data !== true) {
      console.error(`[v0] ${version} RC logging returned an invalid persistence result`)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error"
    console.error(`[v0] ${version} RC logging failed: ${message}`)
  }
}
