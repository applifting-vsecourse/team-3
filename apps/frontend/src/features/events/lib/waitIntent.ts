/** The way back from signing in that puts the visitor on the waitlist (QA-A008). */
export const withWaitIntent = (from: string): string =>
  `${from}${from.includes("?") ? "&" : "?"}cekat=1`
