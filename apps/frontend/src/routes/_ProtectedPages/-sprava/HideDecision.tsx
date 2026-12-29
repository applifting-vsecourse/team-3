import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { adminKeys } from "@/features/admin/api/adminApi"
import { HideEventDialog } from "@/features/events/components/detail/HideEventDialog"
import { useHideEvent } from "@/features/events/hooks/useModerateEvent"

import { showDecisionError } from "./showDecisionError"

export function HideDecision({ eventId, viewerId }: { eventId: string; viewerId: string }) {
  const queryClient = useQueryClient()
  const hide = useHideEvent(eventId, viewerId)
  return (
    <HideEventDialog
      isMainAction
      isPending={hide.isPending}
      onHide={(reason) =>
        hide.mutateAsync(reason).then(async () => {
          toast.success("Akce je deaktivovaná a nahlášení vyřízená.")
          await queryClient.invalidateQueries({ queryKey: adminKeys.all() })
        }, showDecisionError)
      }
    />
  )
}
