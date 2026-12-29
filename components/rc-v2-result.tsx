import type { StaffViewV2Data } from "@/lib/vehicle-types"

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 border-b border-border py-3">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="text-sm font-medium text-foreground text-pretty">
        {value.trim() !== "" ? value : "—"}
      </dd>
    </div>
  )
}

function statusTone(status: string) {
  const s = status.toLowerCase()
  if (s.includes("active")) {
    return "bg-primary text-primary-foreground"
  }
  return "bg-secondary text-secondary-foreground"
}

export function RcV2Result({ data }: { data: StaffViewV2Data }) {
  return (
    <section aria-label="Vehicle RC details (V2)" className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Registration number
            </span>
            <span className="font-mono text-2xl font-semibold tracking-widest text-foreground">
              {data.rc_number || "—"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {data.status.trim() !== "" && (
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusTone(data.status)}`}>
                {data.status}
              </span>
            )}
            <span className="rounded-full border border-border px-3 py-1 text-xs font-semibold text-muted-foreground">
              V2
            </span>
          </div>
        </div>
      </header>

      <dl className="grid grid-cols-1 gap-x-8 rounded-xl border border-border bg-card p-5 sm:grid-cols-2">
        <Field label="Status as on" value={data.status_as_on} />
        <Field label="Vehicle Category" value={data.vehicle_category} />
        <Field label="Vehicle Class" value={data.vehicle_class} />
        <Field label="Manufacturer" value={data.maker} />
        <Field label="Model" value={data.model} />
        <Field label="Fuel type" value={data.fuel} />
        <Field label="Emission norms" value={data.norms} />
        <Field label="Body type" value={data.body_type} />
        <Field label="Colour" value={data.colour} />
        <Field label="Registration date" value={data.registration_date} />
        <Field label="RC expiry date" value={data.rc_expiry_date} />
        <Field label="Tax valid until" value={data.vehicle_tax_upto} />
        <Field label="Manufacturing month/year" value={data.manufacturing} />
        <Field label="Cubic capacity" value={data.cubic_capacity} />
        <Field label="Cylinders" value={data.cylinders} />
        <Field label="Seat capacity" value={data.seat_capacity} />
        <Field label="Sleeper capacity" value={data.sleeper_capacity} />
        <Field label="Standing capacity" value={data.standing_capacity} />
        <Field label="Unladen weight" value={data.unladen_weight} />
        <Field label="Gross weight" value={data.gross_weight} />
        <Field label="Wheelbase" value={data.wheelbase} />
      </dl>
    </section>
  )
}
