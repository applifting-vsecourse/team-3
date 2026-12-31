import { useState } from "react"
import { Loader2, LogOut } from "lucide-react"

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
 * „Odejít“ beside the member's status (#469): a quiet button, confirmed first, as withdrawing a
 * request is. The dialog says what leaving takes with it, the places on the group's members-only
 * events (#266) — the sentence the bar used to carry under the button.
 */
export function LeaveGroupButton({
  isPending,
  isRecruitingPaused,
  onConfirm,
}: {
  isPending: boolean
  /** Paused (#606): whoever leaves can't come back until it recruits again (QA-A099). */
  isRecruitingPaused: boolean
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
          variant="ghost"
          // DESIGN › Accessibility: a 40 px target on a phone
          className="h-11 px-3 text-destructive hover:text-destructive max-[409px]:w-11 md:order-last md:self-center"
          aria-label="Odejít ze skupiny"
          disabled={isPending}
        >
          {isPending ? <Loader2 className="animate-spin" /> : <LogOut />}
          <span className="max-[409px]:sr-only">
            Odejít<span className="max-md:hidden"> ze skupiny</span>
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Odejít ze skupiny?</DialogTitle>
          <DialogDescription>
            Odchodem se odhlásíš i z nadcházejících akcí skupiny jen pro členy a zruší se tvoje
            čekající žádosti na ně.
            {isRecruitingPaused
              ? " Skupina teď nenabírá, takže se vrátíš jen na pozvánku od správce, nebo až nábor zase otevře."
              : null}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Zpět</Button>
          </DialogClose>
          <Button
            variant="destructive"
            disabled={isPending}
            onClick={() => {
              onConfirm()
              setIsOpen(false)
            }}
          >
            Odejít ze skupiny
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
