import { useId, useState } from "react"
import { Copy, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@/components/ui/alert"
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
  onCloseAutoFocus,
}: {
  groupId: string
  isOpen: boolean
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
}) {
  const create = useCreateGroupInviteLink(groupId)
  // kept apart from the mutation's data, which a new „Vytvořit další“ clears while it runs: the
  // link already made stays on screen, and stays there when the next one fails
  const [link, setLink] = useState<GroupInviteLink | null>(null)
  const createLink = () => create.mutate(undefined, { onSuccess: setLink })
  const close = () => {
    create.reset()
    setLink(null)
    onClose()
  }

  return (
    <Dialog
      open={isOpen}
      isSending={create.isPending}
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen) close()
      }}
    >
      <DialogContent
        shape="panel"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        {link ? (
          <ReadyLink
            link={link}
            isCreating={create.isPending}
            error={create.error?.message}
            onCreateAnother={createLink}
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
              <Alert variant="destructive">
                <AlertDescription>{create.error.message}</AlertDescription>
              </Alert>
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
                onClick={createLink}
              >
                {create.isPending ? <Loader2 className="animate-spin" /> : null}
                Vytvořit odkaz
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
  error,
  onCreateAnother,
  onDone,
}: {
  link: GroupInviteLink
  isCreating: boolean
  /** Why „Vytvořit další“ failed; the link above still works. */
  error?: string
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
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <DialogFooter>
        <Button
          variant="outline"
          disabled={isCreating}
          onClick={onCreateAnother}
        >
          {isCreating ? <Loader2 className="animate-spin" /> : null}
          Vytvořit další
        </Button>
        <Button
          disabled={isCreating}
          onClick={onDone}
        >
          Hotovo
        </Button>
      </DialogFooter>
    </>
  )
}
