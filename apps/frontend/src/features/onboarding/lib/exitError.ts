import { NetworkError, TimeoutError } from "ky"

import { HTTPError } from "@/lib/api-client"

/** Why „Odejít bez uložení“ failed: the reason where it helps the user, not a server's failure. */
export const exitErrorOf = (error: Error): string =>
  error instanceof NetworkError ||
  error instanceof TimeoutError ||
  (error instanceof HTTPError && error.response.status < 500)
    ? error.message
    : "Průvodce se nepodařilo přeskočit. Zkus to znovu."
