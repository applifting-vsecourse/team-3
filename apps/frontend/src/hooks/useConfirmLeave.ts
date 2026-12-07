import { useBlocker, type ShouldBlockFn } from "@tanstack/react-router"

/** Another page, not the same one with another search or hash. */
const leavesPage: ShouldBlockFn = ({ current, next }) => current.pathname !== next.pathname

export type ConfirmLeave = {
  /** The question is open: someone is leaving with unsaved changes. */
  isAsking: boolean
  /** „Zůstat“: the page and its changes stay. */
  stay: () => void
  /** „Odejít“: the changes go, and so does the user, where they were heading. */
  leave: () => void
}

/**
 * Asks before unsaved changes are lost (#332): while `hasUnsavedChanges`, leaving the page in the
 * app — a link, „Zpět“, the header, the bottom navigation, the browser's back — waits for
 * `ConfirmLeaveDialog`, and closing or reloading the tab gets the browser's own question
 * (beforeunload; browsers don't let a page word it). Without unsaved changes nothing is asked and
 * nothing is registered — pass false while saving, too, and once saved.
 */
export function useConfirmLeave(hasUnsavedChanges: boolean): ConfirmLeave {
  const blocker = useBlocker({
    shouldBlockFn: leavesPage,
    enableBeforeUnload: true,
    disabled: !hasUnsavedChanges,
    withResolver: true,
  })
  return {
    isAsking: blocker.status === "blocked",
    stay: () => blocker.reset?.(),
    leave: () => blocker.proceed?.(),
  }
}
