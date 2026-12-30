import { EyeOff } from "lucide-react"
import { toast } from "sonner"

import { useHideGroup } from "@/features/admin/hooks/useReportDecisions"
import { ReasonDialog } from "@/features/events/components/detail/ReasonDialog"

import { showDecisionError } from "./showDecisionError"

/**
 * „Deaktivovat skupinu“ (#71): out of every list, its page only the superadmin's; its upcoming
 * events are deactivated with it and come back with „Vrátit“ in the history.
 */
export function HideGroupDecision({ groupId }: { groupId: string }) {
  const hide = useHideGroup(groupId)
  return (
    <ReasonDialog
      trigger={{ label: "Deaktivovat skupinu", icon: <EyeOff />, variant: "default" }}
      title="Deaktivovat skupinu?"
      description="Skupina zmizí z hledání i z Moje skupiny a na odkazu se ukáže, že neexistuje. Její nadcházející akce se deaktivují. Správci dostanou e-mail s důvodem, členové nic. Skupinu jde vrátit v historii zásahů."
      label="Důvod deaktivace *"
      placeholder="např. Skupina nabízí placené služby, ne společný koníček."
      requiredMessage="Napiš, proč skupinu deaktivuješ"
      // it can be undone: not the destructive tone, as „Deaktivovat akci“
      submit={{ label: "Deaktivovat", variant: "default" }}
      isPending={hide.isPending}
      onSubmit={(reason) =>
        hide
          .mutateAsync(reason)
          .then(
            () => toast.success("Skupina je deaktivovaná a nahlášení vyřízená."),
            showDecisionError,
          )
      }
    />
  )
}
