import { toast } from "sonner"

import type { QueueTarget } from "@/features/admin/api/reportQueueApi"

/** A failed decision says why and keeps its dialog open with what was written. */
export const showDecisionError = (error: Error) => {
  toast.error(error.message)
  throw error
}

/**
 * Whether blocking the person behind the target resolves its reports (review #698): only what
 * the block takes down — the profile, and an upcoming published event, which the block
 * cancels or deactivates (#71, QA-A025). A group, a rating or a past event stays public, its reports open.
 */
export const isResolvedByBlock = (target: QueueTarget, now: Date): boolean =>
  target.targetType === "user" ||
  (target.targetType === "event" &&
    target.context?.kind === "event" &&
    target.context.status === "published" &&
    target.context.startsAt > now)
