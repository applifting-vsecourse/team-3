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

/**
 * What the admin is about to do (#63): remove a member, block a member, or block someone whose
 * request waits.
 */
export type RemovalKind = "remove" | "block-member" | "block-request"

export type Removal = { userId: string; name: string; kind: RemovalKind }

type RemoveMemberDialogProps = {
  /** Who and what; null closes the dialog. */
  removal: Removal | null
  onOpenChange: (open: boolean) => void
  /** It is on its way: no second confirmation, no closing. */
  isPending: boolean
  onConfirm: () => void
  /**
   * Puts the focus back on closing: the dialog opens from a menu whose item is gone by then
   * (review #429), and after a removal the row is gone too.
   */
  returnFocus: () => void
  /** The group recruits nobody now (#606): a removed member can't come back until it does. */
  isRecruitingPaused?: boolean
}

/**
 * The confirmation before removing or blocking (#63): it says what follows for the person and
 * their events, so a stray tap doesn't push anyone out. The texts are the app's, not Figma's
 * yet (team decision 4. 12.: the design comes in the same PR).
 */
export function RemoveMemberDialog({
  removal,
  onOpenChange,
  isPending,
  onConfirm,
  returnFocus,
  isRecruitingPaused = false,
}: RemoveMemberDialogProps) {
  const text = removal ? TEXTS[removal.kind](removal.name, isRecruitingPaused) : null
  return (
    <Dialog
      open={removal !== null}
      onOpenChange={(isOpen) => {
        // closing while it's on its way would hide whether it went through (review #262)
        if (!isOpen && isPending) return
        onOpenChange(isOpen)
      }}
    >
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{text?.title}</DialogTitle>
          <DialogDescription asChild>
            <div className="flex flex-col gap-2">
              {text?.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button
              variant="outline"
              disabled={isPending}
            >
              Ponechat
            </Button>
          </DialogClose>
          <Button
            variant="destructive"
            disabled={isPending}
            onClick={onConfirm}
          >
            {isPending ? <Loader2 className="animate-spin" /> : null}
            {text?.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** No word in them depends on the person's gender: the app doesn't know it. */
const TEXTS: Record<
  RemovalKind,
  (
    name: string,
    isRecruitingPaused: boolean,
  ) => {
    title: string
    paragraphs: string[]
    confirm: string
  }
> = {
  remove: (name, isRecruitingPaused) => ({
    title: "Odebrat ze skupiny?",
    paragraphs: [
      `${name} přestane být členem skupiny a přijde o místa na nadcházejících akcích jen pro členy. Jejich organizátoři se to dozvědí. Přihlášky na veřejné akce skupiny zůstanou.`,
      // paused, a request is refused, only an admin's invite lets one back in (QA-A099)
      isRecruitingPaused
        ? "Dostane upozornění a e-mail. Vrátit se může na pozvánku od správce, nebo až nábor zase zapneš."
        : "Dostane upozornění a e-mail. Do skupiny se může vrátit stejně jako kdokoli jiný.",
    ],
    confirm: "Odebrat",
  }),
  "block-member": (name) => ({
    title: "Zablokovat ve skupině?",
    paragraphs: [
      `${name} přestane být členem skupiny, přijde o místa na všech nadcházejících akcích skupiny a žádnou akci skupiny už neuvidí. Organizátoři akcí se to dozvědí.`,
      "Do skupiny se nemůže vrátit ani požádat o členství. Dostane upozornění a e-mail. Blokaci můžeš kdykoli zrušit v seznamu Zablokovaní.",
    ],
    confirm: "Zablokovat",
  }),
  "block-request": (name) => ({
    title: "Zablokovat ve skupině?",
    paragraphs: [
      `Žádost o členství se zamítne a ${name} už nemůže požádat znovu. Žádnou akci skupiny neuvidí. Přihlášky na nadcházející akce skupiny se zruší.`,
      "Dostane upozornění a e-mail. Blokaci můžeš kdykoli zrušit v seznamu Zablokovaní.",
    ],
    confirm: "Zablokovat",
  }),
}
