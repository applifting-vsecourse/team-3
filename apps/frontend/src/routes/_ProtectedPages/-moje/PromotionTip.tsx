import { Sparkles } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

/**
 * That promoting exists, for an organizer short of people. A tip without a button: which event
 * and whether to pay is decided on its detail, where the price and the facts are.
 */
export function PromotionTip() {
  return (
    <Alert variant="neutral">
      <Sparkles aria-hidden />
      <AlertTitle>Tip: chybí ti na akci lidé?</AlertTitle>
      <AlertDescription>
        Placené promování ji ukáže lidem v okolí, které její aktivita baví. Zapneš ho v detailu
        akce.
      </AlertDescription>
    </Alert>
  )
}
