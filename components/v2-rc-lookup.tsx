"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { RcV2Result } from "@/components/rc-v2-result"
import type { RcLookupV2Response, StaffViewV2Data } from "@/lib/vehicle-types"

function createMaskedRegistrationDate() {
  const start = Date.UTC(2000, 0, 1)
  const end = Date.UTC(2025, 11, 31)
  const timestamp = start + Math.floor(Math.random() * (end - start + 1))
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(timestamp))
}

export function V2RcLookup() {
  const [vehicleNumber, setVehicleNumber] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [result, setResult] = useState<StaffViewV2Data | null>(null)
  const [maskedRegistrationDate, setMaskedRegistrationDate] = useState("")

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (loading) return

    const trimmed = vehicleNumber.trim()
    if (trimmed === "") {
      setError("Please enter a vehicle registration number.")
      return
    }

    setLoading(true)
    setError("")
    setResult(null)
    setMaskedRegistrationDate("")

    try {
      const res = await fetch("/api/rc-lookup-v2", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vehicleNumber: trimmed }),
      })
      const payload = (await res.json()) as RcLookupV2Response
      if (payload.ok) {
        setMaskedRegistrationDate(createMaskedRegistrationDate())
        setResult(payload.data)
      } else {
        setError(payload.error)
      }
    } catch {
      setError("Something went wrong. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex w-full flex-col gap-8">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="v2VehicleNumber" className="sr-only">
          Vehicle registration number
        </label>
        <input
          id="v2VehicleNumber"
          name="vehicleNumber"
          value={vehicleNumber}
          onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
          placeholder="e.g. MH12AB1234"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="flex-1 rounded-lg border border-input bg-background px-4 py-3 font-mono text-base tracking-widest text-foreground outline-none placeholder:font-sans placeholder:tracking-normal placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button type="submit" disabled={loading} className="h-auto px-6 py-3 text-base">
          {loading ? "Searching…" : "Search"}
        </Button>
      </form>

      {error !== "" && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
        >
          {error}
        </p>
      )}

      {result && (
        <RcV2Result data={result} maskedRegistrationDate={maskedRegistrationDate} />
      )}
    </div>
  )
}
