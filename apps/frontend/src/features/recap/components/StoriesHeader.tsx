import { ChevronLeft, ChevronRight, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DialogClose } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

type StoriesHeaderProps = {
  /** „Listopad 2026“ */
  label: string
  /** Which card is open, from 0. */
  step: number
  count: number
  onBack: () => void
  onNext: () => void
}

/** The strips, whose recap it is and the ways on, back and out. */
export function StoriesHeader({ label, step, count, onBack, onNext }: StoriesHeaderProps) {
  return (
    <div className="relative z-20 flex flex-col gap-1 px-4 pt-3">
      <div
        aria-hidden
        className="flex gap-1"
      >
        {Array.from({ length: count }, (_, index) => (
          <span
            key={index}
            className={cn(
              "h-1 flex-1 rounded-full",
              index <= step ? "bg-primary" : "bg-hero-pattern",
            )}
          />
        ))}
      </div>
      <div className="flex items-center">
        <p className="mr-auto text-sm font-semibold">
          {label}
          <span className="sr-only">{`, karta ${step + 1} z ${count}`}</span>
        </p>
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label="Předchozí karta"
          // not `disabled`: the focus would fall off it and the arrow keys with it
          aria-disabled={step === 0}
          className="aria-disabled:opacity-50"
          onClick={onBack}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label="Další karta"
          aria-disabled={step >= count - 1}
          className="aria-disabled:opacity-50"
          onClick={onNext}
        >
          <ChevronRight />
        </Button>
        <DialogClose asChild>
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label="Zavřít"
          >
            <X />
          </Button>
        </DialogClose>
      </div>
    </div>
  )
}
