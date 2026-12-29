import type { StaffViewData } from "@/lib/vehicle-types"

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

export function RcResult({
  data,
  maskedRegistrationDate,
}: {
  data: StaffViewData
  maskedRegistrationDate: string
}) {
  return (
    <section aria-label="Vehicle registration details (V1)" className="flex flex-col gap-6">
      <dl className="grid grid-cols-1 gap-x-8 rounded-xl border border-border bg-card p-5 sm:grid-cols-2">
        <Field label="Synthetic Date (Not Actual)" value={maskedRegistrationDate} />
        <Field label="Status" value={data.status} />
        <Field label="Vehicle Class" value={data.vehicle_class} />
      </dl>
    </section>
  )
}
