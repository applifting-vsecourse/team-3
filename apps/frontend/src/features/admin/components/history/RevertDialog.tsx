import { useState } from "react"
import { Loader2, Undo2 } from "lucide-react"
import { toast } from "sonner"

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

import type { HistoryItem } from "@/features/admin/api/historyApi"
import { useRevertAction } from "@/features/admin/hooks/useRevertAction"
import { actionLabel, revertConsequence } from "@/features/admin/lib/history"

/**
 * „Vrátit“ in the history (#71, B-063) with a confirmation: undoing a block lets the person
 * straight back in, so one misplaced click shouldn't do it.
 */
export function RevertDialog({ item }: { item: HistoryItem }) {
  const [isOpen, setIsOpen] = useState(false)
  const revert = useRevertAction()
  const name = `${actionLabel(item.type)}${item.target.label ? ` – ${item.target.label}` : ""}`
  return (
    <Dialog
      open={isOpen}
      isSending={revert.isPending}
      onOpenChange={setIsOpen}
    >
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-10 shrink-0"
          aria-label={`Vrátit: ${name}`}
        >
          <Undo2 />
          Vrátit
        </Button>
      </DialogTrigger>
      <DialogContent shape="question">
        <DialogHeader>
          <DialogTitle>Vrátit zásah?</DialogTitle>
          <DialogDescription>{name}</DialogDescription>
        </DialogHeader>
        <p className="text-sm">{revertConsequence(item)}</p>
        <DialogFooter>
          <DialogClose asChild>
            <Button
              variant="outline"
              disabled={revert.isPending}
            >
              Zpět
            </Button>
          </DialogClose>
          <Button
            disabled={revert.isPending}
            onClick={() =>
              revert.mutate(item.id, {
                onSuccess: () => {
                  toast.success("Zásah je vrácený.")
                  setIsOpen(false)
                },
                onError: (error) => toast.error(error.message),
              })
            }
          >
            {revert.isPending ? <Loader2 className="animate-spin" /> : <Undo2 />}
            Vrátit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
