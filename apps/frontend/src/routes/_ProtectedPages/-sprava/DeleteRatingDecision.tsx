import { Trash2 } from "lucide-react"
import { toast } from "sonner"

import { useDeleteRating } from "@/features/admin/hooks/useReportDecisions"
import { ReasonDialog } from "@/features/events/components/detail/ReasonDialog"

import { showDecisionError } from "./showDecisionError"

export function DeleteRatingDecision({
  kind,
  ratingId,
}: {
  kind: "rating" | "participant_rating"
  ratingId: string
}) {
  const remove = useDeleteRating({ kind, id: ratingId })
  return (
    <ReasonDialog
      trigger={{ label: "Smazat hodnocení", icon: <Trash2 />, variant: "default" }}
      title="Smazat hodnocení?"
      description="Hodnocení zmizí z akce, profilu i průměrů. Autor o tom nedostane zprávu."
      label="Důvod smazání *"
      placeholder="např. Urážky místo hodnocení akce."
      requiredMessage="Napiš, proč hodnocení mažeš"
      submit={{ label: "Smazat", variant: "destructive" }}
      isPending={remove.isPending}
      onSubmit={(reason) =>
        remove
          .mutateAsync(reason)
          .then(
            () => toast.success("Hodnocení je smazané a nahlášení vyřízená."),
            showDecisionError,
          )
      }
    />
  )
}
