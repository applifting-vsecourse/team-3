import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { apiErrorCode } from "@/lib/api-client"

import type { Plan, ToppingBalance } from "@/features/premium/api/premiumSchemas"
import { useTopEvent } from "@/features/premium/hooks/usePremiumMutations"
import {
  formatToppingEnd,
  TOPPING_WHERE,
  toppingQuestion,
  toppingUntilSentence,
} from "@/features/premium/lib/premiumCopy"
import { nextCreditSource } from "@/features/premium/lib/starterCopy"

import { CreditNote } from "./CreditNote"

/** „Použít 1 ze 3 topování? Akce bude nahoře do …“ — Potvrdit / Zrušit. */
export function TopEventConfirm({
  eventId,
  balance,
  plan,
  endsAt,
  onTopped,
  onDone,
  onShowPlus,
}: {
  eventId: string
  balance: ToppingBalance
  plan: Plan
  endsAt: Date
  onTopped?: () => void
  onDone: () => void
  /** „Co obsahuje Plus“: the offer takes the dialog's place. */
  onShowPlus: () => void
}) {
  const top = useTopEvent(eventId, onTopped)
  // NO_TOPPINGS etc. refresh the state behind (onSettled): the dialog then shows what is true
  const error = top.error && apiErrorCode(top.error) !== "NO_TOPPINGS" ? top.error : null
  return (
    <>
      <DialogHeader>
        <DialogTitle>{toppingQuestion(balance)}</DialogTitle>
        <DialogDescription>
          {toppingUntilSentence(endsAt)} Do té doby bude {TOPPING_WHERE}, se štítkem „Topováno“.
        </DialogDescription>
      </DialogHeader>
      <CreditNote
        kind="topping"
        balance={balance}
        plan={plan}
        hasSourceChanged={Boolean(error && apiErrorCode(error) === "CREDIT_SOURCE_CHANGED")}
        onShowPlus={onShowPlus}
      />
      {error ? (
        <Alert
          variant="destructive"
          role="alert"
        >
          <AlertTitle>Topovat se nepovedlo</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      ) : null}
      <DialogFooter>
        <DialogClose asChild>
          <Button
            variant="outline"
            size="lg"
          >
            Zrušit
          </Button>
        </DialogClose>
        <Button
          size="lg"
          disabled={top.isPending}
          onClick={() =>
            top.mutate(nextCreditSource(balance), {
              onSuccess: (topped) => {
                toast.success(`Akce je topovaná do ${formatToppingEnd(topped.promotedUntil)}.`)
                onDone()
              },
            })
          }
        >
          {top.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
          Potvrdit
        </Button>
      </DialogFooter>
    </>
  )
}
