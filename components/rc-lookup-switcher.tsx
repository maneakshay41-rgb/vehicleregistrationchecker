"use client"

import { useState } from "react"
import { RcLookup } from "@/components/rc-lookup"
import { V2RcLookup } from "@/components/v2-rc-lookup"
import { cn } from "@/lib/utils"

type ApiVersion = "v1" | "v2"

const OPTIONS: { value: ApiVersion; label: string; description: string }[] = [
  {
    value: "v1",
    label: "V1 RC Lookup",
    description: "Check registration status and vehicle details.",
  },
  {
    value: "v2",
    label: "V2 RC Lookup",
    description: "Check registration status and vehicle details.",
  },
]

export function RcLookupSwitcher() {
  const [api, setApi] = useState<ApiVersion | null>(null)

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex min-w-0 flex-col gap-3">
        <legend className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Select lookup API
        </legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {OPTIONS.map((option) => {
            const id = `rc-api-${option.value}`
            const selected = api === option.value
            return (
              <label
                key={option.value}
                htmlFor={id}
                className={cn(
                  "flex cursor-pointer flex-col gap-1 rounded-xl border p-4 transition-colors focus-within:ring-2 focus-within:ring-ring",
                  selected
                    ? "border-primary bg-secondary text-secondary-foreground"
                    : "border-border bg-card hover:bg-muted",
                )}
              >
                <input
                  id={id}
                  type="radio"
                  name="rcApiVersion"
                  value={option.value}
                  checked={selected}
                  onChange={() => setApi(option.value)}
                  className="sr-only"
                />
                <span className="text-sm font-semibold text-foreground">{option.label}</span>
                <span className="text-sm text-muted-foreground">{option.description}</span>
              </label>
            )
          })}
        </div>
      </fieldset>

      {api === "v1" && <RcLookup />}
      {api === "v2" && <V2RcLookup />}
    </div>
  )
}
