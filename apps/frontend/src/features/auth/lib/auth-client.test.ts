import { afterEach, expect, it, vi } from "vitest"

import { authClient } from "./auth-client"

afterEach(() => vi.unstubAllGlobals())

it("says in Czech that the server couldn't be reached", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))),
  )

  await expect(
    authClient.signIn.email({ email: "jana@example.com", password: "Heslo1234" }),
  ).rejects.toThrow("Nepodařilo se spojit se serverem.")
})
