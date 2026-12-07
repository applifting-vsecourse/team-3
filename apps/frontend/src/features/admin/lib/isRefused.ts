import { HTTPError } from "@/lib/api-client"

/**
 * A 4xx answer says why in its own words (e.g. a superadmin without a confirmed age): trying
 * again won't help and it isn't the connection; only the rest is the connection or the server
 * (review #441).
 */
export const isRefused = (error: Error): error is HTTPError =>
  error instanceof HTTPError && error.response.status < 500
