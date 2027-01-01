import { useState } from "react"
import { Ban, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { DESTRUCTIVE_TRIGGER_CLASS } from "@/components/DestructiveSection/DestructiveSection"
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
import { cn } from "@/lib/utils"

import { useDeactivateGroup } from "@/features/groups/hooks/useGroupMutations"

type DeactivateGroupButtonProps = {
  groupId: string
  groupName: string
  onDeactivated: () => void
  className?: string
}

/**
 * „Deaktivovat skupinu“ with its confirmation (Figma D-07a): the group is
 * kept, not deleted, and it can't be undone, so the dialog says what happens.
 * The trigger is the quiet destructive one of its section at the page's bottom (N39).
 */
export function DeactivateGroupButton({
  groupId,
  groupName,
  onDeactivated,
  className,
}: DeactivateGroupButtonProps) {
  const [isOpen, setIsOpen] = useState(false)
  const deactivate = useDeactivateGroup(groupId)

  return (
    <Dialog
      open={isOpen}
      isSending={deactivate.isPending}
      onOpenChange={setIsOpen}
    >
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          className={cn(DESTRUCTIVE_TRIGGER_CLASS, className)}
        >
          <Ban className="size-5" />
          Deaktivovat skupinu
        </Button>
      </DialogTrigger>
      <DialogContent shape="question">
        <DialogHeader>
          <DialogTitle>Deaktivovat skupinu?</DialogTitle>
          <DialogDescription>
            {/* Figma D-07a (revised 30. 11.): the dialog doesn't mention the e-mail the members get (#463) */}
            {groupName} zmizí z hledání a nikdo nový se nepřidá. Nadcházející akce skupiny a
            čekající žádosti o členství se zruší. Členové i proběhlé akce zůstanou.{" "}
            {/* #466: keeping the group is handing it over; in the description, so a screen
                reader reads it when the dialog opens (review #509) */}
            Chceš skupinu jen opustit a zachovat? Předej správcovství některému členovi v seznamu
            Členové a pak ze skupiny odejdi.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button
              variant="outline"
              size="lg"
              className="h-11"
              disabled={deactivate.isPending}
            >
              Zpět
            </Button>
          </DialogClose>
          <Button
            variant="destructive"
            size="lg"
            className="h-11"
            // a second confirmation while the first is on its way would only fail
            disabled={deactivate.isPending}
            // mutateAsync, not mutate's callbacks: the refetched group is inactive, the
            // management page swaps this button for its notice and a callback of an
            // unmounted component would never run
            onClick={async () => {
              try {
                await deactivate.mutateAsync()
              } catch (error) {
                toast.error((error as Error).message)
                return
              }
              onDeactivated()
            }}
          >
            {deactivate.isPending ? <Loader2 className="animate-spin" /> : null}
            Deaktivovat skupinu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
