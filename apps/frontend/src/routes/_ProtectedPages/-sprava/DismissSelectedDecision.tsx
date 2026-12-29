import { X } from "lucide-react"

import { useDismissReports, type ReportRef } from "@/features/admin/hooks/useReportDecisions"
import { countLabel } from "@/features/admin/lib/directory"
import { DISMISS_DIALOG, dismissedToast } from "@/features/admin/lib/dismissal"
import { ReasonDialog } from "@/features/events/components/detail/ReasonDialog"

import { showDecisionError } from "./showDecisionError"

/** „Zamítnout vybrané“ (#71, Figma S-01d): the picked targets' open reports, with why (#596). */
export function DismissSelectedDecision({
  picked,
  onDone,
}: {
  picked: readonly ReportRef[]
  onDone: () => void
}) {
  const dismiss = useDismissReports()
  return (
    <ReasonDialog
      trigger={{
        label: "Zamítnout vybrané",
        icon: <X />,
        variant: "outline",
        className: "",
        disabled: picked.length === 0,
      }}
      title={`Zamítnout nahlášení u ${countLabel(picked.length, ["cíle", "cílů", "cílů"])}?`}
      {...DISMISS_DIALOG}
      submit={{ label: "Zamítnout", variant: "default" }}
      isPending={dismiss.isPending}
      onSubmit={(note) =>
        dismiss.mutateAsync({ targets: picked, note }).then(({ dismissed }) => {
          dismissedToast(
            dismissed,
            `Zamítnuto ${countLabel(dismissed, ["nahlášení", "nahlášení", "nahlášení"])}.`,
          )
          onDone()
        }, showDecisionError)
      }
    />
  )
}
