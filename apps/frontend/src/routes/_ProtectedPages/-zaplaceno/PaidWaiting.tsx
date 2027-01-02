import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"

import { PaidSurface } from "./PaidSurface"

type PaidWaitingProps = {
  /** The page stopped asking by itself: only „Zkontrolovat znovu“ asks from now on. */
  isOnlyManual: boolean
  isChecking: boolean
  onCheck: () => void
}

/**
 * Stripe hasn't confirmed yet: nothing is celebrated and nothing is given. The page asks again
 * by itself for a while and says so; after that it says the truth, that it no longer does, and
 * leaves the button.
 */
export function PaidWaiting({ isOnlyManual, isChecking, onCheck }: PaidWaitingProps) {
  return (
    <PaidSurface isCentered>
      {isOnlyManual && !isChecking ? null : (
        <Loader2
          aria-hidden
          data-slot="paid-spinner"
          className="size-7 text-on-hero motion-safe:animate-spin"
        />
      )}
      <div
        role="status"
        className="flex flex-col gap-3"
      >
        <h1 className="type-title text-balance max-xs:text-2xl">Čekáme na potvrzení platby</h1>
        <p className="text-body text-balance md:text-[17px]">
          {isOnlyManual
            ? "Trvá to déle než obvykle. Stránka se už sama neobnovuje, zkontroluj to prosím znovu."
            : "Většinou to trvá pár vteřin. Stránka se sama obnoví."}
        </p>
      </div>
      <Button
        variant="ghost"
        size="lg"
        className="h-11 w-full max-w-[360px] text-body font-semibold xs:mt-4"
        disabled={isChecking}
        aria-busy={isChecking}
        onClick={onCheck}
      >
        Zkontrolovat znovu
      </Button>
    </PaidSurface>
  )
}
