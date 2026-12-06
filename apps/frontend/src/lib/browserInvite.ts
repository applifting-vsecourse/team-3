/** Where `/pozvanka/{kód}` keeps the code in this browser (features/invites). */
export const BROWSER_INVITE_KEY = "hobbyhub.invite"

/**
 * Forgets the remembered invite (QA-A214): signing out, or into an account that is past its
 * onboarding, leaves no code for the next person on a shared computer. In `lib`, as the
 * sign-in and sign-out hooks can't import the invites feature.
 */
export function forgetBrowserInvite(): void {
  try {
    localStorage.removeItem(BROWSER_INVITE_KEY)
  } catch {
    // no storage: nothing kept
  }
}
