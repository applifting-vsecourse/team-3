import { X } from "lucide-react"

import { useDismissReports, type ReportRef } from "@/features/admin/hooks/useReportDecisions"
import { DISMISS_DIALOG, dismissedToast } from "@/features/admin/lib/dismissal"
import { ReasonDialog } from "@/features/events/components/detail/ReasonDialog"

import { showDecisionError } from "./showDecisionError"

/**
 * „Zamítnout nahlášení“ in Nahlášení, „Zamítnout“ in a panel of Akce a lidé (Figma S-02d): all
 * the target's open reports, with why (#596), confirmed in a dialog; the history shows it (#71).
 */
export function DismissDecision({ target, label }: { target: ReportRef; label: string }) {
  const dismiss = useDismissReports()
  return (
    <ReasonDialog
      trigger={{ label, icon: <X />, variant: "outline", className: "" }}
      title="Zamítnout nahlášení?"
      {...DISMISS_DIALOG}
      submit={{ label: "Zamítnout", variant: "default" }}
      isPending={dismiss.isPending}
      onSubmit={(note) =>
        dismiss
          .mutateAsync({ targets: [target], note })
          .then(
            ({ dismissed }) => dismissedToast(dismissed, "Nahlášení je zamítnuté."),
            showDecisionError,
          )
      }
    />
  )
}
