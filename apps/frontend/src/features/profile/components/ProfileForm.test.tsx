import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { HTTPError } from "@/lib/api-client"
import { catalogKeys } from "@/lib/catalog/catalogQueryOptions"
import { getRememberedLocality, rememberLocality } from "@/lib/catalog/rememberedLocality"

import type { ProfileInput, SelfProfile } from "@/features/profile/api/profileSchemas"

import { ProfileForm } from "./ProfileForm"

const save = vi.hoisted(() => vi.fn())
vi.mock("@/features/profile/hooks/useProfileMutations", () => ({
  useSaveProfile: () => ({ mutateAsync: save, isPending: false, isSuccess: false, error: null }),
}))
// Catalog selection itself has component tests; this stands in for its picked ID.
vi.mock("@/components/CatalogCombobox/LocalityCombobox", () => ({
  LocalityCombobox: ({ onChange }: { onChange: (id: string) => void }) => (
    <button
      type="button"
      onClick={() => onChange("prague")}
    >
      Vybrat Prahu
    </button>
  ),
}))
const locality = { id: "prague", slug: "praha", name: "Praha", parentId: null, lat: 50, lng: 14 }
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
  homeLocality: locality,
  interests: [{ id: "running", name: "Běh" }],
}
function show(shown: SelfProfile = profile) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(catalogKeys.activities(), [
    {
      id: "sport",
      name: "Sport",
      slug: "sport",
      icon: "run",
      activities: [{ id: "running", slug: "beh", name: "Běh", keywords: [] }],
    },
  ])
  client.setQueryData(catalogKeys.localities(), [locality])
  return render(
    <QueryClientProvider client={client}>
      <ProfileForm
        profile={shown}
        interestChoice={({ categories, picked, onToggle }) =>
          categories
            .flatMap((category) => category.activities)
            .map((activity) => (
              <button
                key={activity.id}
                type="button"
                aria-pressed={picked.some(({ id }) => id === activity.id)}
                onClick={() => onToggle(activity)}
              >
                {activity.name}
              </button>
            ))
        }
      />
    </QueryClientProvider>,
  )
}
beforeEach(() => {
  vi.clearAllMocks()
  save.mockImplementation((input: ProfileInput) =>
    Promise.resolve({
      ...profile,
      firstName: input.firstName ?? profile.firstName,
      lastName: input.lastName ?? profile.lastName,
      nickname: input.nickname,
      homeLocality: input.homeLocalityId ? locality : null,
      interests: input.interestIds.map((id) => ({ id, name: "Běh" })),
    }),
  )
})

describe("profile editing (#178)", () => {
  it("can clear interests/locality without passing account identity or email fields", async () => {
    const user = userEvent.setup()
    show()
    await user.click(screen.getByRole("button", { name: "Vymazat lokalitu" }))
    await user.click(screen.getByRole("button", { name: "Běh" }))
    await user.click(screen.getByRole("button", { name: "Uložit změny" }))
    // #346: the first name and surname only when changed
    expect(save).toHaveBeenCalledWith({
      nickname: "Jana N.",
      homeLocalityId: null,
      interestIds: [],
    })
  })
  it("a new home forgets an older pick in this browser, so the lists show it (QA-A236)", async () => {
    const user = userEvent.setup()
    rememberLocality("cele-cesko")
    show({ ...profile, homeLocality: null })

    await user.click(screen.getByRole("button", { name: "Vybrat Prahu" }))
    await user.click(screen.getByRole("button", { name: "Uložit změny" }))

    await vi.waitFor(() => expect(getRememberedLocality()).toBeUndefined())
  })

  it("saving without a new home keeps the pick", async () => {
    const user = userEvent.setup()
    rememberLocality("brno")
    show()

    await user.click(screen.getByRole("button", { name: "Běh" }))
    await user.click(screen.getByRole("button", { name: "Uložit změny" }))

    await vi.waitFor(() => expect(save).toHaveBeenCalled())
    expect(getRememberedLocality()).toBe("brno")
    rememberLocality(undefined)
  })

  // PO 29. 11.: the switch saves on its own (PartnerVisibilitySwitch); a form save that carried
  // a stale copy would put back what the switch just changed
  it("never sends „Ukazovat mě v Najdi parťáka“ with Uložit změny", async () => {
    const user = userEvent.setup()
    show({ ...profile, partnerDiscoverable: false })
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Uložit změny" }))
    expect(save).toHaveBeenCalledOnce()
    expect(save.mock.calls[0]?.[0]).not.toHaveProperty("partnerDiscoverable")
  })
  // the route's dialog has its own tests (InterestsDialog)
  it("picks and unpicks interests in the picker it is given", async () => {
    const user = userEvent.setup()
    show()
    await user.click(screen.getByRole("button", { name: "Běh" }))
    const running = screen.getByRole("button", { name: /Běh/, pressed: false })
    await user.click(running)
    expect(screen.getByRole("button", { name: /Běh/, pressed: true })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Uložit změny" }))
    expect(save).toHaveBeenCalledWith({
      nickname: "Jana N.",
      homeLocalityId: "prague",
      interestIds: ["running"],
    })
  })
  it("the card shows what is picked, without a choice nobody asked for", async () => {
    show()
    expect(screen.getByRole("list", { name: "Vybrané zájmy" })).toHaveTextContent("Běh")
    await userEvent.click(screen.getByRole("button", { name: "Běh" }))
    expect(screen.queryByRole("list", { name: "Vybrané zájmy" })).not.toBeInTheDocument()
    expect(
      screen.getByText("Vyber, co tě baví. Podle toho ti ukážeme akce a parťáky."),
    ).toBeInTheDocument()
  })

  it("never adds a 51st interest", async () => {
    show({
      ...profile,
      interests: Array.from({ length: 50 }, (_, index) => ({ id: `a${index}`, name: `A${index}` })),
    })
    await userEvent.click(screen.getByRole("button", { name: "Běh" }))
    expect(screen.getByRole("button", { name: "Běh" })).toHaveAttribute("aria-pressed", "false")
  })

  it("explains an invalid name before sending any update", async () => {
    const user = userEvent.setup()
    show()
    await user.clear(screen.getByLabelText("Jméno"))
    await user.type(screen.getByLabelText("Jméno"), "Jana 123")
    await user.click(screen.getByRole("button", { name: "Uložit změny" }))
    expect(await screen.findByText(/do jména nepatří/)).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })

  // #346: the first name, surname and nickname, who sees which said under the nickname
  it("edits the first name, surname and nickname", async () => {
    const user = userEvent.setup()
    show()
    expect(screen.getByLabelText("Jméno")).toHaveValue("Jana")
    expect(screen.getByLabelText("Příjmení")).toHaveValue("Nová")
    const nickname = screen.getByLabelText("Přezdívka")
    expect(nickname).toHaveValue("Jana N.")
    expect(nickname).toHaveAccessibleDescription(/^Pod přezdívkou tě uvidí všichni\./)
    await user.clear(screen.getByLabelText("Příjmení"))
    await user.type(screen.getByLabelText("Příjmení"), "Nováková")
    await user.clear(nickname)
    await user.type(nickname, "Janča")
    await user.click(screen.getByRole("button", { name: "Uložit změny" }))
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ lastName: "Nováková", nickname: "Janča" }),
    )
    // the unchanged first name stays out
    expect(save.mock.calls[0]?.[0]).not.toHaveProperty("firstName")
  })

  // review #601: accounts from before with a one-word name, and from Google, have no surname
  it("an account without a surname still saves the rest, and sends no surname", async () => {
    const user = userEvent.setup()
    show({ ...profile, lastName: "" })
    await user.click(screen.getByRole("button", { name: "Běh" }))
    await user.click(screen.getByRole("button", { name: "Uložit změny" }))
    expect(save).toHaveBeenCalledOnce()
    expect(save.mock.calls[0]?.[0]).not.toHaveProperty("lastName")
  })

  it("a surname emptied on purpose is refused", async () => {
    const user = userEvent.setup()
    show()
    await user.clear(screen.getByLabelText("Příjmení"))
    await user.click(screen.getByRole("button", { name: "Uložit změny" }))
    expect(await screen.findByText("Vyplň příjmení")).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })
  it.each([
    ["INVALID_NAME", "Jméno", "Do jména nepatří znak „#“."],
    ["INVALID_LAST_NAME", "Příjmení", "Příjmení může mít nejvýš 60 znaků."],
    ["INVALID_NICKNAME", "Přezdívka", "Znak „<“ do přezdívky nepatří."],
    ["UNKNOWN_LOCALITY", "Domovská lokalita", "Vyber domovskou lokalitu ze seznamu."],
    [
      "HOME_LOCALITY_CHANGE_LIMIT",
      "Domovská lokalita",
      "Domovské místo jde změnit nejvýš třikrát za den. Zkus to zítra.",
    ],
  ])("shows the API's %s at the field it is about", async (code, label, message) => {
    const refusal = new HTTPError(
      new Response(null, { status: 400 }),
      new Request("http://localhost:4050/api/me/profile", { method: "PATCH" }),
      {} as never,
    )
    refusal.data = { code, message }
    refusal.message = message
    save.mockRejectedValue(refusal)
    const user = userEvent.setup()
    show()
    await user.click(screen.getByRole("button", { name: "Uložit změny" }))
    const field = await screen.findByText(message)
    // FormMessage under the field, tied to it by aria-describedby; no alert under the form
    expect(field.closest("[data-slot=form-item]")).toHaveTextContent(label)
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
})
