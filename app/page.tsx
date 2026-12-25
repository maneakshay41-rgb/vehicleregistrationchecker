import { RcLookupSwitcher } from "@/components/rc-lookup-switcher"
import { LogoutButton } from "@/components/logout-button"

export default function Page() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-10 px-4 py-12 sm:py-20">
      <header className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-4">
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Vehicle Registration Lookup
          </span>
          <LogoutButton />
        </div>
        <h1 className="text-3xl font-semibold text-balance text-foreground sm:text-4xl">
          Check Vehicle Details
        </h1>
        <p className="text-base text-muted-foreground text-pretty">
          Enter a registration number to view available vehicle and registration details.
        </p>
      </header>

      <RcLookupSwitcher />
    </main>
  )
}
