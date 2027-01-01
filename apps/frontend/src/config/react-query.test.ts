import { MutationObserver, onlineManager } from "@tanstack/react-query"
import { afterEach, expect, it, vi } from "vitest"

import { queryClient } from "./react-query"

afterEach(() => onlineManager.setOnline(true))

it("sending without a connection fails instead of waiting for it in silence", async () => {
  onlineManager.setOnline(false)
  const send = vi.fn(() => Promise.reject(new Error("Nepodařilo se spojit se serverem.")))
  const mutation = new MutationObserver(queryClient, { mutationFn: send })

  await expect(mutation.mutate()).rejects.toThrow("Nepodařilo se spojit se serverem.")
  expect(mutation.getCurrentResult().isPending).toBe(false)
})
