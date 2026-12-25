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

/** Only non-personal vehicle and registration details sent to staff clients. */
export interface StaffViewData {
  rc_number: string
  registration_date: string
  status: string
  maker_description: string
  maker_model: string
  variant: string
  fuel_type: string
  body_type: string
  registered_at: string
  rto_code: string
  vehicle_category: string
  vehicle_class: string
  pucc_upto: string
}

export type RcLookupResponse =
  | { ok: true; data: StaffViewData }
  | { ok: false; error: string }

/** Only non-personal vehicle and registration details sent to staff clients. */
export interface StaffViewV2Data {
  rc_number: string
  status: string
  status_as_on: string
  vehicle_class: string
  vehicle_category: string
  maker: string
  model: string
  fuel: string
  norms: string
  body_type: string
  colour: string
  registration_date: string
  rc_expiry_date: string
  vehicle_tax_upto: string
  manufacturing: string
  cubic_capacity: string
  cylinders: string
  seat_capacity: string
  sleeper_capacity: string
  standing_capacity: string
  unladen_weight: string
  gross_weight: string
  wheelbase: string
}

export type RcLookupV2Response =
  | { ok: true; data: StaffViewV2Data }
  | { ok: false; error: string }
