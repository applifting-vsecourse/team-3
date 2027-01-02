import { Sparkles } from "lucide-react"

/**
 * That promoting exists, for an organizer short of people: a strip on the paid surface. No
 * button and nothing to click: which event and whether to pay is decided on its detail, where
 * the price and the facts are.
 */
export function PromotionTip() {
  return (
    <div
      data-slot="promotion-tip"
      className="flex items-start gap-3 rounded-2xl on-plus p-4"
    >
      <Sparkles
        aria-hidden
        className="size-5 shrink-0 text-primary"
      />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="type-row-title">Chybí ti na akci lidé?</p>
        <p className="text-sm text-on-hero-muted">
          Placené promování ji ukáže lidem v okolí, které její aktivita baví. Zapneš ho v detailu
          akce.
        </p>
      </div>
    </div>
  )
}
