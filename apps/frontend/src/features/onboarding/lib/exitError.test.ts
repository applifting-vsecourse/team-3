import { describe, expect, it } from "vitest"

import { HTTPError } from "@/lib/api-client"

import { exitErrorOf } from "./exitError"

const refusal = (status: number, message: string) => {
  const request = new Request("http://localhost/api")
  const error = new HTTPError(new Response(null, { status }), request, {} as never)
  error.message = message
  return error
}

describe("exitErrorOf", () => {
  it("says the API's reason for a refusal", () => {
    expect(exitErrorOf(refusal(401, "Přihlas se znovu."))).toBe("Přihlas se znovu.")
  })

  it.each([refusal(500, "Internal server error"), new Error("Unexpected token")])(
    "keeps a server's failure to itself: %s",
    (error) => {
      expect(exitErrorOf(error)).toBe("Průvodce se nepodařilo přeskočit. Zkus to znovu.")
    },
  )
})
