import type { EventLevel } from "@/features/events/api/eventSchemas"

/** The level as the form offers it and the detail shows it (#543). */
export const LEVEL_LABELS: Record<EventLevel, string> = {
  all: "Pro všechny",
  beginner: "Začátečníci",
  intermediate: "Středně pokročilí",
  advanced: "Pokročilí",
}

const czk = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 0 })

/**
 * The price on the detail (#543): 0 is „Zdarma“, a price „120 Kč na osobu“. Null — not
 * given — has no label at all: an unknown price must never read as free.
 */
export function priceLabel(priceCzk: number | null | undefined): string | null {
  if (priceCzk === null || priceCzk === undefined) return null
  if (priceCzk === 0) return "Zdarma"
  return `${czk.format(priceCzk)} Kč na osobu`
}
