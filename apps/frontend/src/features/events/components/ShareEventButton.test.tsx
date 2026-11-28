import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { anOccupancy } from "@/test/anOccupancy"
import { stubResizableWindow } from "@/test/stubResizableWindow"

import { ShareEventButton } from "@/features/events/components/ShareEventButton"
import type { ShareImage } from "@/features/events/hooks/useShareImages"
import { shareCardText, shareMessage, type ShareableEvent } from "@/features/events/lib/shareCard"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

// jsdom has no canvas: the images are the hook's, drawn in the browser
const storyFile = new File(["png"], "hobbyhub-volejbal-na-pankraci-pribeh.png", {
  type: "image/png",
})
const squareFile = new File(["png"], "hobbyhub-volejbal-na-pankraci-ctverec.png", {
  type: "image/png",
})
const images: ShareImage[] = [
  { kind: "story", label: "Příběh", file: storyFile, url: "blob:story", width: 1080, height: 1920 },
  {
    kind: "square",
    label: "Čtverec",
    file: squareFile,
    url: "blob:square",
    width: 1080,
    height: 1080,
  },
]
vi.mock("@/features/events/hooks/useShareImages", () => ({
  useShareImages: (_event: unknown, _url: string, isEnabled: boolean) =>
    isEnabled ? images : undefined,
}))

const event: ShareableEvent = {
  id: "e1",
  title: "Volejbal na Pankráci",
  startsAt: new Date("2026-10-23T15:30:00Z"),
  endsAt: null,
  address: "Hala Pankrác, Praha 4",
  activity: { slug: "volejbal", name: "Volejbal" },
  locality: { name: "Praha 4" },
  ...anOccupancy(3, 4, 8),
}
const detailUrl = `${window.location.origin}/akce/e1`
const message = shareMessage(shareCardText(event, detailUrl))

function stubNavigator(overrides: Partial<Navigator>) {
  vi.stubGlobal("navigator", { ...navigator, share: undefined, canShare: undefined, ...overrides })
}

describe("ShareEventButton on a phone", () => {
  beforeEach(() => {
    // vaul's sheet reads matchMedia and captures the pointer, which jsdom lacks
    stubResizableWindow(false)
    Object.defineProperty(Element.prototype, "setPointerCapture", {
      value: () => undefined,
      configurable: true,
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it("opens the share sheet with its title, the images and the actions", async () => {
    stubNavigator({})
    render(
      <ShareEventButton
        event={event}
        label="Sdílet"
        isInBar
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: "Sdílet" }))

    const sheet = await screen.findByRole("dialog", { name: "Sdílet akci" })
    expect(within(sheet).getByRole("heading", { name: "Sdílet akci" })).toHaveFocus()
    const picker = within(sheet).getByRole("radiogroup", { name: "Obrázek ke sdílení" })
    expect(within(picker).getByRole("radio", { name: "Příběh" })).toBeChecked()
    expect(within(picker).getByRole("radio", { name: "Čtverec" })).not.toBeChecked()
    expect(within(sheet).getByRole("button", { name: "Uložit obrázek" })).toBeVisible()
    expect(within(sheet).getByRole("button", { name: "Kopírovat odkaz" })).toBeVisible()
    expect(within(sheet).getByRole("link", { name: "WhatsApp" })).toHaveAttribute(
      "href",
      expect.stringContaining("https://wa.me/?text="),
    )
    // no Web Share API: neither the image's nor the system's share sheet
    expect(within(sheet).queryByRole("button", { name: "Sdílet obrázek" })).toBeNull()
    expect(within(sheet).queryByRole("button", { name: "Další…" })).toBeNull()
  })

  it("shares the picked image as a file where the phone can take it", async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    stubNavigator({ share, canShare: () => true })
    const user = userEvent.setup()
    render(
      <ShareEventButton
        event={event}
        label="Sdílet"
      />,
    )

    await user.click(screen.getByRole("button", { name: "Sdílet" }))
    const sheet = await screen.findByRole("dialog", { name: "Sdílet akci" })
    await user.click(within(sheet).getByRole("button", { name: "Sdílet obrázek" }))

    expect(share).toHaveBeenCalledWith({
      files: [storyFile],
      title: "Volejbal na Pankráci",
      text: `${message} ${detailUrl}`,
    })
    // the system's own sheet with the link is there too
    await user.click(within(sheet).getByRole("button", { name: "Další…" }))
    expect(share).toHaveBeenLastCalledWith({
      title: "Volejbal na Pankráci",
      text: message,
      url: detailUrl,
    })
  })

  it("copies the detail's link, from the management too, and says so", async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    // after setup(): user-event installs its own clipboard on the navigator
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    window.history.pushState({}, "", "/akce/e1/sprava")
    render(
      <ShareEventButton
        event={event}
        label="Sdílet odkaz"
      />,
    )

    await user.click(screen.getByRole("button", { name: "Sdílet odkaz" }))
    const sheet = await screen.findByRole("dialog", { name: "Sdílet akci" })
    await user.click(within(sheet).getByRole("button", { name: "Kopírovat odkaz" }))

    expect(writeText).toHaveBeenCalledWith(detailUrl)
    expect(toast.success).toHaveBeenCalledWith("Odkaz je zkopírovaný.")
  })
})

describe("ShareEventButton on desktop", () => {
  beforeEach(() => {
    stubResizableWindow(true)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it("opens a dialog with the link, the image and the networks; Esc returns to the button", async () => {
    const user = userEvent.setup()
    render(
      <ShareEventButton
        event={event}
        label="Sdílet odkaz"
      />,
    )
    const trigger = screen.getByRole("button", { name: "Sdílet odkaz" })

    await user.click(trigger)

    const dialog = await screen.findByRole("dialog", { name: "Sdílet akci" })
    expect(within(dialog).getByRole("textbox", { name: "Odkaz na akci" })).toHaveValue(detailUrl)
    expect(within(dialog).getByRole("button", { name: "Kopírovat odkaz" })).toBeVisible()
    expect(within(dialog).getByRole("button", { name: "Stáhnout obrázek" })).toBeVisible()
    expect(within(dialog).getByRole("link", { name: "Facebook" })).toHaveAttribute(
      "href",
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(detailUrl)}`,
    )
    expect(within(dialog).getByRole("link", { name: "X" })).toHaveAttribute(
      "href",
      expect.stringContaining("https://x.com/intent/tweet?"),
    )
    expect(within(dialog).getByRole("link", { name: "E-mail" })).toHaveAttribute(
      "href",
      expect.stringMatching(/^mailto:\?subject=Volejbal%20na%20Pankr%C3%A1ci&body=/),
    )
    expect(within(dialog).getByRole("link", { name: "WhatsApp" })).toBeVisible()

    await user.keyboard("{Escape}")

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(trigger).toHaveFocus()
  })

  it("downloads the picked image", async () => {
    const user = userEvent.setup()
    const createObjectURL = vi.fn(() => "blob:download")
    Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true })
    Object.defineProperty(URL, "revokeObjectURL", { value: vi.fn(), configurable: true })
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined)
    render(
      <ShareEventButton
        event={event}
        label="Sdílet odkaz"
      />,
    )

    await user.click(screen.getByRole("button", { name: "Sdílet odkaz" }))
    const dialog = await screen.findByRole("dialog", { name: "Sdílet akci" })
    await user.click(within(dialog).getByRole("radio", { name: "Čtverec" }))
    await user.click(within(dialog).getByRole("button", { name: "Stáhnout obrázek" }))

    expect(createObjectURL).toHaveBeenCalledWith(squareFile)
    expect(click).toHaveBeenCalled()
    click.mockRestore()
  })
})
