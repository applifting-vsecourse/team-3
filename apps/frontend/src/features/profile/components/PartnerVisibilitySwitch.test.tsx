import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { profileKeys } from "@/features/profile/api/profileQueryOptions"
import type { SelfProfile } from "@/features/profile/api/profileSchemas"

import { PartnerVisibilitySwitch } from "./PartnerVisibilitySwitch"

const { api } = vi.hoisted(() => ({ api: { patch: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

const profile: SelfProfile = {
  id: "owner",
  name: "Jana Nová",
  firstName: "Jana",
  lastName: "Nová",
  nickname: "Jana N.",
  email: "jana@example.com",
  emailVerified: true,
  hasPassword: true,
  bio: null,
  photoKey: null,
  visibility: { photo: "everyone", bio: "everyone", pastEvents: "friends" },
  partnerDiscoverable: true,
  homeLocality: null,
  interests: [],
}

/** The page reads the profile from the cache, as ProfileEditPage does. */
function Page({ onSaved }: { onSaved: () => Promise<void> }) {
  const query = useQuery({
    queryKey: profileKeys.self("owner"),
    queryFn: () => Promise.resolve(profile),
    staleTime: Infinity,
  })
  return query.data ? (
    <PartnerVisibilitySwitch
      profile={query.data}
      onSaved={onSaved}
    />
  ) : null
}

function show(start: SelfProfile = profile, onSaved = vi.fn(() => Promise.resolve())) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  client.setQueryData(profileKeys.self("owner"), start)
  render(
    <QueryClientProvider client={client}>
      <Page onSaved={onSaved} />
    </QueryClientProvider>,
  )
  return { client, onSaved }
}

const answer = (body: SelfProfile) => ({ json: () => Promise.resolve(body) })
const theSwitch = () => screen.getByRole("switch", { name: "Ukazovat mě v Najdi parťáka" })

beforeEach(() => {
  api.patch.mockReset()
})

describe("PartnerVisibilitySwitch (PO 29. 11.)", () => {
  it("is a labelled switch, on by default, that says what others see", () => {
    show()

    const control = theSwitch()
    expect(control).toBeChecked()
    expect(control).toHaveAccessibleDescription(
      /jméno, profilovou fotku \(pokud ji ukazuješ všem\), zájmy, přibližnou vzdálenost a počet společných akcí, nikdy přesné místo\. Když to vypneš, neuvidíš tam nikoho ani ty\./,
    )
  })

  it("switches off at once, sending the value (not a toggle), and refreshes what depends on it", async () => {
    const user = userEvent.setup()
    api.patch.mockReturnValue(answer({ ...profile, partnerDiscoverable: false }))
    const { client, onSaved } = show()

    await user.click(theSwitch())

    expect(api.patch).toHaveBeenCalledWith("me/profile", {
      json: { partnerDiscoverable: false },
    })
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Vypnuto. V Najdi parťáka tě nikdo neuvidí.",
    )
    expect(theSwitch()).not.toBeChecked()
    expect(client.getQueryData<SelfProfile>(profileKeys.self("owner"))?.partnerDiscoverable).toBe(
      false,
    )
    expect(onSaved).toHaveBeenCalledOnce()
  })

  it("switches back on, also by its label (a bigger target)", async () => {
    const user = userEvent.setup()
    api.patch.mockReturnValue(answer({ ...profile, partnerDiscoverable: true }))
    show({ ...profile, partnerDiscoverable: false })
    expect(theSwitch()).not.toBeChecked()

    await user.click(screen.getByText("Ukazovat mě v Najdi parťáka"))

    expect(api.patch).toHaveBeenCalledWith("me/profile", { json: { partnerDiscoverable: true } })
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Zapnuto. Lidé z okolí tě v Najdi parťáka uvidí.",
    )
  })

  it("shows the new state while saving and ignores more presses: two quick presses never race", async () => {
    const user = userEvent.setup()
    let finish: (body: SelfProfile) => void = () => undefined
    // ky's response: patch() returns something with .json(), here one that waits
    api.patch.mockImplementation(() => ({
      json: () =>
        new Promise<SelfProfile>((resolve) => {
          finish = resolve
        }),
    }))
    show()

    await user.click(theSwitch())
    expect(theSwitch()).not.toBeChecked()
    expect(theSwitch()).toHaveAttribute("aria-busy", "true")
    await user.click(theSwitch())
    await user.click(theSwitch())

    expect(api.patch).toHaveBeenCalledOnce()
    finish({ ...profile, partnerDiscoverable: false })
    await waitFor(() => expect(theSwitch()).toHaveAttribute("aria-busy", "false"))
    expect(theSwitch()).not.toBeChecked()
  })

  it("a failure puts the saved state back and says so, with the API's words", async () => {
    const user = userEvent.setup()
    api.patch.mockImplementation(() => ({
      json: () => Promise.reject(new Error("Nepodařilo se spojit se serverem.")),
    }))
    show()

    await user.click(theSwitch())

    expect(await screen.findByRole("alert")).toHaveTextContent("Nepodařilo se spojit se serverem.")
    expect(theSwitch()).toBeChecked()
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("a failure without a message still says what to do", async () => {
    const user = userEvent.setup()
    api.patch.mockImplementation(() => ({ json: () => Promise.reject(new Error("")) }))
    show()

    await user.click(theSwitch())

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Nastavení se nepodařilo uložit. Zkus to znovu.",
    )
  })
})
