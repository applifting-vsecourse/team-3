import { useId } from "react"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import type { PlusProduct } from "@/features/premium/lib/premiumCopy"

const PERIODS: { product: PlusProduct; label: string }[] = [
  { product: "plus", label: "Měsíčně" },
  { product: "plus_year", label: "Ročně" },
]

/**
 * „Měsíčně / Ročně“ for Plus (#354) on /tarify and /platba: the kit's single-choice
 * `ToggleGroup` as the okolí chips (DESIGN.md › Okolí), dark when picked, 40 px high for touch.
 * `saving` („2 měsíce zdarma“) follows as a quiet line, never inside the chip.
 */
export function PlusPeriodToggle({
  value,
  onChange,
  saving,
}: {
  value: PlusProduct
  onChange: (product: PlusProduct) => void
  saving: string | null
}) {
  const labelId = useId()
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p
        id={labelId}
        className="text-sm font-semibold"
      >
        Platit
      </p>
      <ToggleGroup
        type="single"
        aria-labelledby={labelId}
        value={value}
        // a single group can be emptied by a second click; the period stays then
        onValueChange={(next) => {
          const period = PERIODS.find((option) => option.product === next)
          if (period) onChange(period.product)
        }}
        spacing={2}
        className="flex-wrap"
      >
        {PERIODS.map((option) => (
          <ToggleGroupItem
            key={option.product}
            value={option.product}
            variant="outline"
            className="h-10 rounded-full px-4 data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:font-semibold data-[state=on]:text-background"
          >
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {saving ? <p className="text-sm text-muted-foreground">Ročně máš {saving}.</p> : null}
    </div>
  )
}
