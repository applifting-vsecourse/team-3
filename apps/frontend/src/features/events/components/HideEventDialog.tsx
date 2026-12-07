import { EyeOff } from "lucide-react"

import { ReasonDialog } from "@/features/events/components/ReasonDialog"

type HideEventDialogProps = {
  isPending: boolean
  /**
   * Správa's panel (#353, Figma S-02d): „Deaktivovat akci“ as its main button. The detail keeps
   * the outline „Deaktivovat“ among its actions.
   */
  isMainAction?: boolean
  /**
   * Resolves once the event is deactivated, and the dialog closes; rejects
   * when it couldn't be, and the dialog stays open to try again.
   */
  onHide: (reason: string) => Promise<unknown>
}

/**
 * The superadmin deactivates an event (#308), with the pattern of „Zrušit
 * akci“: a required reason, which goes to the history of interventions.
 * Unlike cancelling, it can be undone. The organizer is e-mailed with the
 * reason, the participants and the waiting without it (#464).
 */
export function HideEventDialog({ isPending, isMainAction = false, onHide }: HideEventDialogProps) {
  return (
    <ReasonDialog
      trigger={
        isMainAction
          ? { label: "Deaktivovat akci", icon: <EyeOff />, variant: "default" }
          : { label: "Deaktivovat", icon: <EyeOff /> }
      }
      title="Deaktivovat akci?"
      description="Akce zmizí z výpisu, mapy, úvodní stránky i z Moje akce a na odkazu se ukáže, že není dostupná. Organizátor dostane e-mail s důvodem, účastníci a čekající e-mail bez důvodu. Akci jde kdykoli obnovit."
      label="Důvod deaktivace *"
      placeholder="např. Akce nabízí placené služby, ne společný koníček."
      requiredMessage="Napiš, proč akci deaktivuješ"
      // it can be undone: not the destructive tone of cancelling (review #380)
      submit={{ label: "Deaktivovat", variant: "default" }}
      isPending={isPending}
      onSubmit={onHide}
    />
  )
}
