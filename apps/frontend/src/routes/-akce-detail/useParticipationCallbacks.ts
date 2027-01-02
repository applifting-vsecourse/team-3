import { toast } from "sonner"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import {
  useJoinEvent,
  useJoinWaitlist,
  useLeaveEvent,
  useLeaveWaitlist,
} from "@/features/events/hooks/useParticipation"
import { freedPlaceRule, WAITING_TOAST } from "@/features/events/lib/waitlistText"

/**
 * The detail's „Přijdu“, „Nepřijdu“ and „Čekat na místo“: each says how it went in a toast, and
 * a refusal is the API's own Czech message (e.g. „Akce je plná.“). A failure is thrown on, so
 * the button stays as it was.
 */
export function useParticipationCallbacks(eventId: string, userId: string) {
  const join = useJoinEvent(eventId, userId)
  const leave = useLeaveEvent(eventId, userId)
  const joinWaitlist = useJoinWaitlist(eventId, userId)
  const leaveWaitlist = useLeaveWaitlist(eventId, userId)

  const failWith = (error: Error): never => {
    toast.error(error.message)
    throw error
  }

  return {
    isPending: join.isPending || leave.isPending,
    joinWaitlist: joinWaitlist.mutateAsync,
    onJoin: (message?: string | null) =>
      join.mutateAsync(message).then((updated) => {
        toast.success(
          updated.myParticipation === "pending" ? "Žádost je odeslaná." : "Máš na akci místo.",
        )
        return updated
      }, failWith),
    onLeave: (event: EventDetail) => {
      // a withdrawn request never had a place to give up
      const isWithdrawingRequest = event.myParticipation === "pending"
      return leave
        .mutateAsync()
        .then(
          () => toast.success(isWithdrawingRequest ? "Žádost je stažená." : "Na akci už nejdeš."),
          failWith,
        )
    },
    waitlist: {
      isPending: joinWaitlist.isPending || leaveWaitlist.isPending,
      onJoin: () =>
        joinWaitlist
          .mutateAsync()
          .then((updated) => toast.success(WAITING_TOAST[freedPlaceRule(updated)]), failWith),
      onLeave: () =>
        leaveWaitlist.mutateAsync().then((updated) => {
          // they got the place meanwhile: not waiting any more doesn't mean not going
          if (updated.myParticipation === "approved") {
            toast.info("Místo už máš. Když nemůžeš přijít, odhlas se.")
          } else toast.success("Na místo už nečekáš.")
        }, failWith),
    },
  }
}
