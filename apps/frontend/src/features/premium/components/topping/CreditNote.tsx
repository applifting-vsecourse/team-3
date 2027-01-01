import { useQuery } from "@tanstack/react-query"

import { Button } from "@/components/ui/button"

import { plansQueryOptions } from "@/features/premium/api/premiumQueryOptions"
import type { Plan, ToppingBalance } from "@/features/premium/api/premiumSchemas"
import { creditNote, type CreditKind } from "@/features/premium/lib/starterCopy"

type CreditNoteProps = {
  kind: CreditKind
  balance: ToppingBalance
  plan: Plan
  hasSourceChanged: boolean
  onShowPlus: () => void
}

/**
 * Under the confirmation's sentence: that it is free and how many are left, or which one goes
 * when there are more kinds. Who has no Plus can look at what it holds, here in the dialog.
 */
export function CreditNote({ kind, balance, plan, hasSourceChanged, onShowPlus }: CreditNoteProps) {
  const plans = useQuery(plansQueryOptions())
  const note = creditNote(kind, balance, plan, plans.data, hasSourceChanged)
  if (!note) return null
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-sm text-muted-foreground">{note}</p>
      {plan === "free" ? (
        <Button
          variant="link"
          className="h-auto p-0 font-medium text-foreground underline underline-offset-4"
          onClick={onShowPlus}
        >
          Co obsahuje Plus
        </Button>
      ) : null}
    </div>
  )
}
