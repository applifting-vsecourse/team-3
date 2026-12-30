import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { catalogKeys } from "@/lib/catalog/catalogQueryOptions"

import { InterestsDialog } from "@/features/onboarding/components/InterestsDialog/InterestsDialog"
import type { SelfProfile } from "@/features/profile/api/profileSchemas"
import { ProfileForm } from "@/features/profile/components/ProfileForm"

// /profil/upravit puts the interests' dialog into the profile's form: the real dialog inside the
// real form, as the route composes them
const save = vi.hoisted(() => vi.fn())
vi.mock("@/features/profile/hooks/useProfileMutations", () => ({
  useSaveProfile: () => ({ mutateAsync: save, isPending: false, isSuccess: false, error: null }),
}))

const locality = { id: "prague", slug: "praha", name: "Praha", parentId: null, lat: 50, lng: 14 }
// through `unknown`: Najdi parťáka (#472) adds a required `partnerDiscoverable` to the profile, and
// the fixture must type-check before and after it, whichever of the two is merged first
const profile = {
  id: "owner",
  name: "Jana Nová",
  firstName: "Jana",
  lastName: "Nová",
  nickname: "Jana N.",
  email: "jana@example.com",
  emailVerified: true,
  hasPassword: true,
  // #64: photo, bio and who sees them
  bio: null,
  photoKey: null,
  visibility: { photo: "everyone", bio: "everyone", pastEvents: "friends" },
  homeLocality: locality,
  interests: [],
  partnerDiscoverable: true,
} as unknown as SelfProfile

describe("/profil/upravit › Zájmy (#418)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // a wide window: the choice is the dialog, not the phone's panel
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: !query.includes("reduce"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  })
  afterEach(() => vi.unstubAllGlobals())

  const show = () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(catalogKeys.activities(), [
      {
        id: "sport",
        name: "Sport",
        slug: "sport",
        icon: "run",
        activities: [{ id: "volleyball", slug: "volejbal", name: "Volejbal", keywords: [] }],
      },
    ])
    client.setQueryData(catalogKeys.localities(), [locality])
    render(
      <QueryClientProvider client={client}>
        <ProfileForm
          profile={profile}
          interestChoice={(choice) => <InterestsDialog {...choice} />}
        />
      </QueryClientProvider>,
    )
    return userEvent.setup()
  }

  it("Enter in the activity search searches, it doesn't save the profile", async () => {
    const user = show()
    await user.click(screen.getByRole("button", { name: "Upravit zájmy" }))
    await user.type(screen.getByRole("searchbox"), "volejbal{Enter}")

    expect(save).not.toHaveBeenCalled()
    expect(screen.getByRole("heading", { name: "Výsledky pro „volejbal“" })).toBeInTheDocument()
  })

  it("„Hotovo“ keeps the pick in the form, only „Uložit změny“ saves it", async () => {
    save.mockImplementation(() => Promise.resolve(profile))
    const user = show()
    const edit = screen.getByRole("button", { name: "Upravit zájmy" })
    await user.click(edit)
    await user.click(screen.getByRole("button", { name: "Sport" }))
    await user.click(screen.getByRole("button", { name: "Volejbal" }))
    await user.click(screen.getByRole("button", { name: "Hotovo" }))

    await waitFor(() => expect(edit).toHaveFocus())
    expect(screen.getByRole("list", { name: "Vybrané zájmy" })).toHaveTextContent("Volejbal")
    expect(save).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: "Uložit změny" }))
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ interestIds: ["volleyball"] }))
  })
})
