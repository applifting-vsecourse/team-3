import { useEffect, useRef } from "react"
import { Check } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DialogClose, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

import type { PremiumStatus, Product } from "@/features/premium/api/premiumSchemas"
import { paidSentence } from "@/features/premium/lib/premiumCopy"

type PaidStepProps = {
  product: Product
  premium: PremiumStatus
  /** The way on from where the dialog was opened („Topovat akci“); without it only „Zavřít“. */
  continueLabel?: string
  onContinue?: () => void
}

/**
 * Paid, inside the dialog (Figma T-04z, T-04zd): the dialog keeps its title „HobbyHub Plus“, under
 * it /platba's calm confirmation (the check scales in only under `motion-safe:`) with „Zaplaceno“
 * focused so a screen reader hears it, then one way on — back to what was being done — and „Zavřít“.
 */
export function PaidStep({ product, premium, continueLabel, onContinue }: PaidStepProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  return (
    <>
      <DialogHeader>
        <DialogTitle>HobbyHub Plus</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col items-start gap-4">
        <span
          aria-hidden
          className="flex size-14 items-center justify-center rounded-full border border-tile-border bg-secondary text-secondary-foreground motion-safe:duration-500 motion-safe:animate-in motion-safe:zoom-in-50"
        >
          <Check className="size-7" />
        </span>
        <h3
          ref={heading}
          tabIndex={-1}
          className="type-feature outline-none"
        >
          Zaplaceno
        </h3>
        <DialogDescription className="text-body text-foreground">
          {paidSentence(product, premium)}
        </DialogDescription>
      </div>
      <p className="text-sm text-muted-foreground">
        Platba byla jen simulovaná, nic se nezaplatilo. Potvrzení ti pošleme e-mailem.
      </p>
      <div className="flex flex-col gap-2">
        {continueLabel && onContinue ? (
          <Button
            size="lg"
            onClick={onContinue}
          >
            {continueLabel}
          </Button>
        ) : null}
        <DialogClose asChild>
          <Button
            variant={continueLabel ? "ghost" : "default"}
            size="lg"
          >
            Zavřít
          </Button>
        </DialogClose>
      </div>
    </>
  )
}
