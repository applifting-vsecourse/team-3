/** Events happen in Prague: every date and time is Prague time, wherever the browser is. */
export const PRAGUE_TZ = "Europe/Prague"

export const MINUTE_MS = 60 * 1000
export const HOUR_MS = 60 * MINUTE_MS
export const DAY_MS = 24 * HOUR_MS

/**
 * How long typing pauses before a search or a check runs: the result (and what a screen
 * reader says) follows a pause in typing, not every key. Clerk waits 350 ms, Bitwarden 300 ms.
 */
export const DEBOUNCE_MS = 300
