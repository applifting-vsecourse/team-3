import { apiErrorCode } from "@/lib/api-client"

export const GONE_MESSAGE = "Profil už není dostupný."
/** The request was taken back meanwhile; the card is back with „Přidat“, if any is left today. */
export const withdrawnMessage = (left: number): string =>
  left > 0 ? "Žádost už mezitím neplatí. Můžeš poslat svoji." : "Žádost už mezitím neplatí."

/** The HTTP status of the API's refusal (ky's HTTPError); undefined for a network failure. */
export const statusOf = (error: unknown): number | undefined =>
  (error as { response?: { status?: number } } | null)?.response?.status

/**
 * What a refused action means for the card:
 * - `gone`: the account is gone (deleted, blocked); a refusal that won't change, so the card
 *   stays away instead of coming back to be refused again
 * - `done`: already asked or friends (another tab, a lost answer), as if sent now
 * - `withdrawn`: „Přijmout“ on a request taken back meanwhile; the person is still there to add
 * - `limit`: the day's limit; the server knows better than the count the deck had
 * - `retry`: anything else, the card comes back to try again
 */
export type Refusal = "gone" | "done" | "withdrawn" | "limit" | "retry"

export function requestRefusal(error: unknown): Refusal {
  const status = statusOf(error)
  if (status === 404) return "gone"
  if (status === 409) return apiErrorCode(error) === "NO_REQUEST" ? "withdrawn" : "done"
  if (status === 429) return "limit"
  return "retry"
}

/** A skip only knows the account being gone; anything else brings the card back. */
export const skipRefusal = (error: unknown): Extract<Refusal, "gone" | "retry"> =>
  statusOf(error) === 404 ? "gone" : "retry"
