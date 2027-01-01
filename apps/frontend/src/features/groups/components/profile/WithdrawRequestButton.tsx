import { useState } from "react"
import { Loader2, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

/**
 * „Stáhnout žádost“, worded like withdrawing a request to join an event
 * (Figma A-05b) and confirmed the same way, so a stray tap doesn't drop it.
 */
export function WithdrawRequestButton({
  isRecruitingPaused,
  isPending,
  onConfirm,
}: {
  /** Paused: a withdrawn request can't be sent again for now. */
  isRecruitingPaused: boolean
  isPending: boolean
  onConfirm: () => void
}) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <Dialog
      open={isOpen}
      onOpenChange={setIsOpen}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="lg"
          className="h-11 w-full"
          // a second confirmation while the first is on its way would only fail
          disabled={isPending}
        >
          {isPending ? <Loader2 className="animate-spin" /> : <X />}
          Stáhnout žádost
        </Button>
      </DialogTrigger>
      <DialogContent shape="question">
        <DialogHeader>
          <DialogTitle>Stáhnout žádost o členství?</DialogTitle>
          <DialogDescription>
            Správce ji pak už nebude moct schválit.{" "}
            {isRecruitingPaused
              ? "Skupina teď nenabírá, takže o členství zatím nepůjde požádat znovu."
              : "O členství půjde kdykoli požádat znovu."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Zpět</Button>
          </DialogClose>
          <Button
            disabled={isPending}
            onClick={() => {
              onConfirm()
              setIsOpen(false)
            }}
          >
            Stáhnout žádost
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
