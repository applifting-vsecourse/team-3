import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import type { PlusProduct } from "@/features/premium/lib/premiumCopy"

/**
 * „Měsíčně / Ročně · 990 Kč“ for Plus (#354) on /tarify and /platba, as Figma T-02r / T-02rd
 * draw it: one rounded control with two segments of the same width, the picked one dark, the
 * year's price in its segment. `saving` („2 měsíce zdarma“) follows under it as a quiet line.
 * The kit's single-choice `ToggleGroup`, so it reads as one choice of two; 40 px high for touch.
 */
export function PlusPeriodToggle({
  value,
  onChange,
  saving,
  yearPrice,
  isDisabled,
}: {
  value: PlusProduct
  onChange: (product: PlusProduct) => void
  saving: string | null
  /** „990 Kč“: a year of Plus, from the API's prices. */
  yearPrice: string
  /** While paying: the payment under way is for the period picked when „Zaplatit“ was clicked. */
  isDisabled?: boolean
}) {
  const periods: { product: PlusProduct; label: string }[] = [
    { product: "plus", label: "Měsíčně" },
    { product: "plus_year", label: `Ročně · ${yearPrice}` },
  ]
  return (
    <div className="flex flex-col items-start gap-2">
      <ToggleGroup
        type="single"
        aria-label="Platit měsíčně, nebo ročně"
        value={value}
        disabled={isDisabled}
        // a single group can be emptied by a second click; the period stays then
        onValueChange={(next) => {
          const period = periods.find((option) => option.product === next)
          if (period) onChange(period.product)
        }}
        // not 0: the kit squares the segments of a joined group, these stay rounded
        spacing={1}
        className="grid w-full max-w-sm grid-cols-2 rounded-full border border-control-border bg-card p-1"
      >
        {periods.map((option) => (
          <ToggleGroupItem
            key={option.product}
            value={option.product}
            className="h-10 rounded-full px-4 data-[state=on]:bg-foreground data-[state=on]:font-semibold data-[state=on]:text-background"
          >
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {saving ? <p className="text-sm text-muted-foreground">Ročně máš {saving}.</p> : null}
    </div>
  )
}
