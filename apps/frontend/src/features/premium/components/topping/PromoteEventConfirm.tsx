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

import { usePromoteEvent } from "@/features/premium/hooks/usePremiumMutations"
import {
  formatToppingEnd,
  promotionQuestion,
  promotionUntilSentence,
} from "@/features/premium/lib/premiumCopy"

export function PromoteEventConfirm({
  eventId,
  total,
  endsAt,
  why,
  onPromoted,
  onDone,
}: {
  eventId: string
  total: number
  endsAt: Date
  why: string
  onPromoted?: () => void
  onDone: () => void
}) {
  const promote = usePromoteEvent(eventId, onPromoted)
  // NO_PROMOTIONS refreshes the state behind (onSettled): the dialog then shows what is true
  const error =
    promote.error && apiErrorCode(promote.error) !== "NO_PROMOTIONS" ? promote.error : null
  return (
    <>
      <DialogHeader>
        <DialogTitle>{promotionQuestion(total)}</DialogTitle>
        <DialogDescription>
          {why} {promotionUntilSentence(endsAt)}
        </DialogDescription>
      </DialogHeader>
      {error ? (
        <Alert
          variant="destructive"
          role="alert"
        >
          <AlertTitle>Promovat se nepovedlo</AlertTitle>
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
          disabled={promote.isPending}
          onClick={() =>
            promote.mutate(undefined, {
              onSuccess: (promoted) => {
                toast.success(
                  `Akce je promovaná do ${formatToppingEnd(promoted.recommendedUntil)}.`,
                )
                onDone()
              },
            })
          }
        >
          {promote.isPending ? (
            <Loader2
              aria-hidden
              className="size-4 animate-spin"
            />
          ) : null}
          Promovat
        </Button>
      </DialogFooter>
    </>
  )
}
