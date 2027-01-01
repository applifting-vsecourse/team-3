import { usernameClient } from "better-auth/client/plugins"
import { createAuthClient } from "better-auth/react"

import { env } from "@/config/env"
import { NO_CONNECTION } from "@/lib/api-client"

/** BetterAuth passes on the browser's own English sentence when it can't reach the server. */
const fetchInCzech: typeof fetch = async (input, init) => {
  try {
    return await fetch(input, init)
  } catch (error) {
    throw error instanceof TypeError ? new Error(NO_CONNECTION, { cause: error }) : error
  }
}

export const authClient = createAuthClient({
  baseURL: env.VITE_BETTER_AUTH_URL,
  plugins: [usernameClient()],
  fetchOptions: { customFetchImpl: fetchInCzech },
})
