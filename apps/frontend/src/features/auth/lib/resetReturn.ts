import { HOUR_MS } from "@/lib/time"

const KEY = "hobbyhub:reset-from"
// as long as the link in the e-mail is valid
const VALID_MS = HOUR_MS

/**
 * The page signing in was to return to, kept while the password is reset (QA-A143): the link
 * in the e-mail opens a new tab with no `from`, so it waits in this browser for an hour, as
 * long as the link is valid. Nothing when storage is unavailable.
 */
export function rememberResetFrom(from: string | undefined, now = Date.now()): void {
  try {
    if (from) localStorage.setItem(KEY, JSON.stringify({ from, at: now }))
    else localStorage.removeItem(KEY)
  } catch {
    // private mode without storage: the reset still works, only lands on the default page
  }
}

/** The kept page, once: taken out, so a later sign-in doesn't land there again. */
export function takeResetFrom(now = Date.now()): string | undefined {
  try {
    const raw = localStorage.getItem(KEY)
    localStorage.removeItem(KEY)
    if (!raw) return undefined
    const { from, at } = JSON.parse(raw) as { from?: unknown; at?: unknown }
    if (typeof from !== "string" || typeof at !== "number" || now - at > VALID_MS) return undefined
    return from
  } catch {
    return undefined
  }
}
