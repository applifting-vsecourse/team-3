import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useOpenerFocus } from "@/hooks/useOpenerFocus"

import type { RequestQueue } from "@/features/groups/hooks/useRequestQueue"
import { joinCountSentence } from "@/features/groups/lib/joinCountSentence"

/** „Schválit všechny“ (QA-A046), as an event's requests have it: one after another, one toast. */
export function ApproveAllDialog({
  queue,
  isOpen,
  onOpenChange,
}: {
  queue: RequestQueue
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}) {
  // the button is gone with the last but one request: the next one or the members
  const openerFocus = useOpenerFocus(queue.nextFocusRef)
  return (
    <Dialog
      open={isOpen}
      isSending={queue.isApprovingAll}
      onOpenChange={onOpenChange}
    >
      <DialogContent
        shape="question"
        {...openerFocus}
      >
        <DialogHeader>
          <DialogTitle>Schválit všechny žádosti?</DialogTitle>
          <DialogDescription>
            {joinCountSentence(queue.requests.length)} Každý dostane upozornění. Koho nechceš,
            zamítni nejdřív zvlášť.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Zpět</Button>
          </DialogClose>
          <Button
            disabled={queue.isApprovingAll}
            onClick={async () => {
              await queue.approveAll()
              onOpenChange(false)
            }}
          >
            {queue.isApprovingAll ? <Loader2 className="size-4 animate-spin" /> : null}
            Schválit všechny
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
