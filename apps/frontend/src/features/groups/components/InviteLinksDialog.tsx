import { useId } from "react"
import { Copy } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

import type { GroupInviteLink } from "@/features/groups/api/groupInviteSchemas"
import { useCreateGroupInviteLink } from "@/features/groups/hooks/useGroupInvite"
import { inviteValidUntil } from "@/features/groups/lib/groupInvite"

const copy = async (url: string) => {
  try {
    await navigator.clipboard.writeText(url)
    toast.success("Odkaz je zkopírovaný.")
  } catch {
    toast.error("Odkaz se nepodařilo zkopírovat.")
  }
}

/**
 * Figma D-07ld → D-07kd (#742): what the link does and „Vytvořit odkaz“, then the link just
 * created, ready to copy. One link, one person, a week (PO 6. 12.): nothing to choose and no list
 * to keep (PO 7. 12.). „Vytvořit další“ for the next person.
 */
export function InviteLinksDialog({
  groupId,
  isOpen,
  onClose,
}: {
  groupId: string
  isOpen: boolean
  onClose: () => void
}) {
  const create = useCreateGroupInviteLink(groupId)
  const close = () => {
    create.reset()
    onClose()
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen && !create.isPending) close()
      }}
    >
      <DialogContent className="border-card-border">
        {create.data ? (
          <ReadyLink
            link={create.data}
            isCreating={create.isPending}
            onCreateAnother={() => create.mutate()}
            onDone={close}
          />
        ) : (
          <>
            <DialogTitle>Odkaz bez schvalování</DialogTitle>
            <DialogDescription>
              Kdo odkaz otevře, je rovnou členem bez schvalování. Odkaz platí 7 dní a přidá se přes
              něj jeden člověk. Pro dalšího vytvoř nový.
            </DialogDescription>
            {create.isError ? (
              <p
                role="alert"
                className="text-sm text-destructive"
              >
                {create.error.message}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                variant="outline"
                disabled={create.isPending}
                onClick={close}
              >
                Zavřít
              </Button>
              <Button
                disabled={create.isPending}
                onClick={() => create.mutate()}
              >
                {create.isPending ? "Vytvářím…" : "Vytvořit odkaz"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Figma D-07kd: the link just created, to copy and send to one person. */
function ReadyLink({
  link,
  isCreating,
  onCreateAnother,
  onDone,
}: {
  link: GroupInviteLink
  isCreating: boolean
  onCreateAnother: () => void
  onDone: () => void
}) {
  const inputId = useId()
  return (
    <>
      <DialogTitle>Odkaz je připravený</DialogTitle>
      <DialogDescription>
        Pošli ho jednomu člověku. {inviteValidUntil(link.expiresAt)} a přidá se přes něj jen ten,
        kdo ho otevře první.
      </DialogDescription>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-0 flex-1 basis-48 flex-col gap-2">
          <Label htmlFor={inputId}>Odkaz s pozvánkou</Label>
          <Input
            id={inputId}
            readOnly
            value={link.url}
            onFocus={(event) => event.currentTarget.select()}
            className="h-11"
          />
        </div>
        <Button
          variant="outline"
          size="lg"
          className="h-11"
          onClick={() => void copy(link.url)}
        >
          <Copy /> Kopírovat
        </Button>
      </div>
      <DialogFooter>
        <Button
          variant="outline"
          disabled={isCreating}
          onClick={onCreateAnother}
        >
          {isCreating ? "Vytvářím…" : "Vytvořit další"}
        </Button>
        <Button onClick={onDone}>Hotovo</Button>
      </DialogFooter>
    </>
  )
}
