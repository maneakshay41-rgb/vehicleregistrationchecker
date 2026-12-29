export interface ChallanDetail {
  challan_number: string
  challan_date: string
  amount: string
  status: string
  accused_name: string
  offences: string[]
}

export interface VehicleRcData {
  rc_number: string
  owner_name: string
  mobile_number: string
  registration_date: string
  maker_description: string
  maker_model: string
  variant: string
  fuel_type: string
  body_type: string
  insurance_company: string
  insurance_upto: string
  pucc_upto: string
  registered_at: string
  rc_status: string
  rto_code: string
  vehicle_category: string
  vehicle_class: string
  challan_details: ChallanDetail[]
}

/** Minimal V1 fields that are safe to return to staff clients. */
export interface StaffViewData {
  status: string
  vehicle_class: string
}

export type RcLookupResponse =
  | { ok: true; data: StaffViewData }
  | { ok: false; error: string }

/** Minimal V2 fields that are safe to return to staff clients. */
export interface StaffViewV2Data {
  status: string
  vehicle_class: string
}

export type RcLookupV2Response =
  | { ok: true; data: StaffViewV2Data }
  | { ok: false; error: string }
