import type { EventInput } from "@/features/events/api/eventSchemas"

type StartVisibilityOptions = {
  /** Members-only needs Plus: the free ones are used up. */
  isLocked: boolean
  /** Free members-only events left without Plus; null when they aren't counted. */
  starterLeft: number | null
  isRecruitingPaused: boolean
  /** Who sees the event this one copies. */
  copied: EventInput["visibility"]
}

/**
 * What „Kdo akci uvidí“ starts on for a new group event. While recruiting is paused even a copy
 * starts members-only, but not when it would take one of the few free ones unasked: then only a
 * copy of a members-only event does.
 */
export function startVisibility({
  isLocked,
  starterLeft,
  isRecruitingPaused,
  copied,
}: StartVisibilityOptions): EventInput["visibility"] {
  if (isLocked) return "public"
  if (starterLeft !== null) return copied ?? "public"
  return isRecruitingPaused ? "members" : copied
}
