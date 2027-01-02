import { Ban } from "lucide-react"

import { ReasonDialog } from "./ReasonDialog"

export const CANCEL_EVENT_NOTICE =
  "Akce zmizí ze seznamu a z mapy. Kdo má k akci přístup, uvidí přes odkaz i tvůj důvod zrušení."

type CancelEventDialogProps = {
  isPending: boolean
  /** Figma D-03d: a quiet ghost with its icon beside „Upravit akci“; outline elsewhere. */
  triggerVariant?: "outline" | "ghost"
  className?: string
  /** What happens to a running promotion (`cancelPromotionNote`). */
  promotionNote?: string | null
  /**
   * Resolves once the event is cancelled, and the dialog closes; rejects when
   * it couldn't be, and the dialog stays open to try again.
   */
  onCancel: (reason: string) => Promise<unknown>
}

/**
 * The organizer cancels the event (#52, B-028): a required reason, which the
 * participants see on the detail. The event is never deleted.
 */
export function CancelEventDialog({
  isPending,
  onCancel,
  triggerVariant = "outline",
  className,
  promotionNote,
}: CancelEventDialogProps) {
  return (
    <ReasonDialog
      trigger={{ label: "Zrušit akci", icon: <Ban />, variant: triggerVariant, className }}
      title="Zrušit akci?"
      description={[
        CANCEL_EVENT_NOTICE,
        "Upozornění dostanou přihlášení i ti, kdo si akci uložili nebo čekají na schválení či volné místo.",
        promotionNote,
      ]
        .filter(Boolean)
        .join(" ")}
      label="Důvod zrušení *"
      placeholder="např. Herna má ten den zavřeno."
      requiredMessage="Napiš, proč se akce ruší"
      submit={{ label: "Zrušit akci", variant: "destructive" }}
      isPending={isPending}
      onSubmit={onCancel}
    />
  )
}
