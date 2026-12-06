import { Flag } from "lucide-react"

import { cn } from "@/lib/utils"

import type { BadgeTone } from "@/features/admin/lib/directory"

// Figma Badge/Stav (Obrys, Tmavý, Tichý): the shape of the Status badge, every fill with its edge
const TONES: Record<BadgeTone, string> = {
  outline: "border-control-border text-foreground",
  dark: "border-control-border bg-foreground text-background",
  quiet: "border-control-border bg-badge-neutral text-badge-neutral-foreground",
}

/** A state in Správa: „Zveřejněná“, „Deaktivovaná“, „Zablokováno“ (#353). */
export function AdminBadge({ label, tone }: { label: string; tone: BadgeTone }) {
  return (
    <span
      className={cn(
        "inline-flex min-h-6 w-fit items-center rounded-full border px-2 text-xs leading-tight font-semibold",
        TONES[tone],
      )}
    >
      {label}
    </span>
  )
}

/**
 * „3 nahlášení“ as an outline pill with a flag, like a card's tag (DESIGN.md › Card tags):
 * never filled, so it never reads as the state beside it.
 */
export function ReportsTag({ label }: { label: string }) {
  return (
    <span className="inline-flex min-h-6 w-fit items-center gap-1 rounded-full border border-control-border px-2 py-0.5 text-xs leading-tight font-semibold text-foreground">
      <Flag
        aria-hidden
        className="size-3.5 shrink-0"
      />
      {label}
    </span>
  )
}
