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

// jsdom has no canvas: the images are the hook's, drawn in the browser (drawShareCard.test.ts)
const anImage = (kind: ShareImage["kind"], label: string, height: number): ShareImage => ({
  kind,
  label,
  alt: `${label}: Volejbal na Pankráci`,
  file: new File(["png"], `hobbyhub-volejbal-${kind}.png`, { type: "image/png" }),
  url: `blob:${kind}`,
  width: 1080,
  height,
})
const images: ShareImage[] = [
  anImage("sticker", "Nálepka", 1350),
  anImage("story", "Story 9:16", 1920),
  anImage("card", "Karta", 1350),
]
const [sticker, story] = images as [ShareImage, ShareImage, ShareImage]
let hookImages: ShareImage[] | undefined = images
vi.mock("@/features/events/hooks/useShareImages", () => ({
  useShareImages: (_event: unknown, _url: string, isEnabled: boolean) =>
    isEnabled ? hookImages : undefined,
}))

const event: ShareableEvent = {
  id: "e1",
  title: "Volejbal na Pankráci",
  startsAt: new Date("2026-10-23T15:30:00Z"),
  endsAt: null,
  address: "Hala Pankrác, Praha 4",
  lat: 50.05,
  lng: 14.43,
  activity: { slug: "volejbal", name: "Volejbal", category: { icon: "ball" } },
  locality: { name: "Praha 4" },
  ...anOccupancy(3, 4, 8),
}
const detailUrl = `${window.location.origin}/akce/e1`
const message = shareMessage(shareCardText(event, detailUrl))

function stubNavigator(overrides: Partial<Navigator>) {
  vi.stubGlobal("navigator", { ...navigator, share: undefined, canShare: undefined, ...overrides })
}

function stubDownload() {
  const createObjectURL = vi.fn(() => "blob:download")
  Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true })
  Object.defineProperty(URL, "revokeObjectURL", { value: vi.fn(), configurable: true })
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined)
  return { createObjectURL, click }
}

async function openSheet(label = "Sdílet") {
  const user = userEvent.setup()
  render(
    <ShareEventButton
      event={event}
      label={label}
    />,
  )
  await user.click(screen.getByRole("button", { name: label }))
  const sheet = await screen.findByRole("dialog", { name: "Sdílet akci" })
  return { user, sheet }
}

const targetNames = (sheet: HTMLElement) => {
  const list = within(sheet).getByRole("heading", { name: "Sdílet do" }).nextElementSibling
  return within(list as HTMLElement)
    .getAllByRole("listitem")
    .map((item) => item.textContent)
}

describe("ShareEventButton on a phone", () => {
  // jsdom doesn't scroll
  const scrollTo = vi.fn()

  beforeEach(() => {
    hookImages = images
    // vaul's sheet reads matchMedia and captures the pointer, which jsdom lacks
    stubResizableWindow(false)
    Object.defineProperty(Element.prototype, "setPointerCapture", {
      value: () => undefined,
      configurable: true,
    })
    Object.defineProperty(Element.prototype, "scrollTo", { value: scrollTo, configurable: true })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it("opens the sheet with the three images, the dots and the phone's targets", async () => {
    stubNavigator({})
    const { sheet } = await openSheet()

    expect(within(sheet).getByRole("heading", { name: "Sdílet akci" })).toHaveFocus()
    // the slide in view is named; the others are hidden from a screen reader until swiped to
    expect(within(sheet).getByRole("group", { name: "Nálepka, 1 ze 3" })).toBeVisible()
    for (const name of ["Story 9:16, 2 ze 3", "Karta, 3 ze 3"]) {
      expect(sheet.querySelector(`[aria-label="${name}"]`)).toHaveAttribute("aria-hidden", "true")
    }
    expect(within(sheet).getByRole("img", { name: "Nálepka: Volejbal na Pankráci" })).toHaveClass(
      "checkerboard",
    )
    expect(within(sheet).getByText("Průhledné")).toBeVisible()

    const dots = within(sheet).getByRole("radiogroup", { name: "Vybrat obrázek" })
    expect(within(dots).getByRole("radio", { name: "Nálepka" })).toBeChecked()
    expect(within(dots).getAllByRole("radio")).toHaveLength(3)

    // no Web Share API: neither „Další“ nor the share sheet behind „Do příběhu“
    expect(targetNames(sheet)).toEqual([
      "Do příběhu",
      "WhatsApp",
      "Messenger",
      "Zprávy",
      "Facebook",
      "Kopírovat odkaz",
      "Stáhnout obrázek",
    ])
    expect(within(sheet).getByRole("link", { name: "WhatsApp" })).toHaveAttribute(
      "href",
      expect.stringContaining("https://wa.me/?text="),
    )
    expect(within(sheet).getByRole("link", { name: "Zprávy" })).toHaveAttribute(
      "href",
      expect.stringMatching(/^sms:\?&body=/),
    )
  })

  it("shows the loading state while the images are drawn", async () => {
    hookImages = undefined
    stubNavigator({})
    const { sheet } = await openSheet()

    expect(within(sheet).getByRole("status")).toHaveTextContent("Připravujeme obrázky…")
    expect(within(sheet).queryByRole("button", { name: "Do příběhu" })).toBeNull()
    expect(within(sheet).getByRole("button", { name: "Kopírovat odkaz" })).toBeVisible()
  })

  it("moves between the images with a dot and with the arrow keys", async () => {
    stubNavigator({})
    const { user, sheet } = await openSheet()
    const dots = within(sheet).getByRole("radiogroup", { name: "Vybrat obrázek" })

    await user.click(within(dots).getByRole("radio", { name: "Karta" }))
    expect(within(dots).getByRole("radio", { name: "Karta" })).toBeChecked()
    expect(within(sheet).getByRole("group", { name: "Karta, 3 ze 3" })).toBeVisible()
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ behavior: "smooth" }))

    const strip = within(sheet).getByLabelText("Obrázky ke sdílení, šipkami vlevo a vpravo")
    strip.focus()
    await user.keyboard("{ArrowLeft}")
    expect(within(dots).getByRole("radio", { name: "Story 9:16" })).toBeChecked()
    await user.keyboard("{Home}")
    expect(within(dots).getByRole("radio", { name: "Nálepka" })).toBeChecked()
    // the first stays the first
    await user.keyboard("{ArrowLeft}")
    expect(within(dots).getByRole("radio", { name: "Nálepka" })).toBeChecked()
  })

  it("sends the image in view to the story through the phone's share sheet", async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    stubNavigator({ share, canShare: () => true })
    const { user, sheet } = await openSheet()

    await user.click(
      within(within(sheet).getByRole("radiogroup", { name: "Vybrat obrázek" })).getByRole("radio", {
        name: "Story 9:16",
      }),
    )
    await user.click(within(sheet).getByRole("button", { name: "Do příběhu" }))

    expect(share).toHaveBeenCalledWith({ files: [story.file] })
  })

  it("sends the image in view with the message and the link through the phone's share sheet", async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    stubNavigator({ share, canShare: () => true })
    const { user, sheet } = await openSheet()

    // the sheet takes the picture: „Poslat s obrázkem“ first, the apps of Figma A-05t stay
    expect(targetNames(sheet)).toEqual([
      "Poslat s obrázkem",
      "Do příběhu",
      "WhatsApp",
      "Messenger",
      "Zprávy",
      "Facebook",
      "Kopírovat odkaz",
      "Stáhnout obrázek",
      "Další",
    ])
    expect(within(sheet).queryByText(/neumí poslat obrázek/)).toBeNull()
    expect(
      within(sheet).getByText(
        "WhatsApp, Messenger, Zprávy a Facebook pošlou jen odkaz s textem. Obrázek pošleš přes „Poslat s obrázkem“.",
      ),
    ).toBeInTheDocument()

    await user.click(
      within(within(sheet).getByRole("radiogroup", { name: "Vybrat obrázek" })).getByRole("radio", {
        name: "Story 9:16",
      }),
    )
    await user.click(within(sheet).getByRole("button", { name: "Poslat s obrázkem" }))

    expect(share).toHaveBeenCalledWith({
      files: [story.file],
      title: "Volejbal na Pankráci",
      text: `${message}\n${detailUrl}`,
    })
  })

  it("keeps the apps' links, the system's link sheet and a hint where files can't be shared", async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    stubNavigator({ share, canShare: () => false })
    const { user, sheet } = await openSheet()

    expect(targetNames(sheet)).toEqual([
      "Do příběhu",
      "WhatsApp",
      "Messenger",
      "Zprávy",
      "Facebook",
      "Kopírovat odkaz",
      "Stáhnout obrázek",
      "Další",
    ])
    expect(within(sheet).getByText(/neumí poslat obrázek/)).toBeVisible()

    await user.click(within(sheet).getByRole("button", { name: "Další" }))
    expect(share).toHaveBeenCalledWith({
      title: "Volejbal na Pankráci",
      text: message,
      url: detailUrl,
    })
  })

  it("downloads the image for the story where files can't be shared, and says so", async () => {
    stubNavigator({ share: vi.fn(), canShare: () => false })
    const { createObjectURL, click } = stubDownload()
    const { user, sheet } = await openSheet()

    await user.click(within(sheet).getByRole("button", { name: "Do příběhu" }))

    expect(createObjectURL).toHaveBeenCalledWith(sticker.file)
    expect(click).toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalledWith("Obrázek je stažený.", expect.anything())
  })

  it("takes closing the phone's share sheet as no error", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("Share canceled", "AbortError"))
    stubNavigator({ share, canShare: () => true })
    const { user, sheet } = await openSheet()

    await user.click(within(sheet).getByRole("button", { name: "Do příběhu" }))
    await user.click(within(sheet).getByRole("button", { name: "Poslat s obrázkem" }))

    expect(share).toHaveBeenCalledTimes(2)
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("copies the detail's link, from the management's anchor too, and says so", async () => {
    stubNavigator({})
    window.history.pushState({}, "", "/akce/e1#sprava")
    const { user, sheet } = await openSheet("Sdílet odkaz")
    const writeText = vi.fn().mockResolvedValue(undefined)
    // after setup(): user-event installs its own clipboard on the navigator
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })

    await user.click(within(sheet).getByRole("button", { name: "Kopírovat odkaz" }))

    expect(writeText).toHaveBeenCalledWith(detailUrl)
    expect(toast.success).toHaveBeenCalledWith("Odkaz je zkopírovaný.")
  })

  it("copies the old way where the Clipboard API is missing", async () => {
    stubNavigator({})
    const { user, sheet } = await openSheet()
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true })
    const execCommand = vi.fn(() => true)
    Object.defineProperty(document, "execCommand", { value: execCommand, configurable: true })

    await user.click(within(sheet).getByRole("button", { name: "Kopírovat odkaz" }))

    expect(execCommand).toHaveBeenCalledWith("copy")
    expect(toast.success).toHaveBeenCalledWith("Odkaz je zkopírovaný.")
  })

  it("downloads the image in view", async () => {
    stubNavigator({})
    const { createObjectURL } = stubDownload()
    const { user, sheet } = await openSheet()

    await user.click(within(sheet).getByRole("button", { name: "Stáhnout obrázek" }))

    expect(createObjectURL).toHaveBeenCalledWith(sticker.file)
  })
})

describe("ShareEventButton on desktop", () => {
  beforeEach(() => {
    hookImages = images
    stubResizableWindow(true)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it("opens a dialog with the link and only the targets a computer has; Esc returns", async () => {
    // a desktop browser with the Web Share API still gets no app-only targets
    stubNavigator({ share: vi.fn(), canShare: () => false })
    const { user, sheet: dialog } = await openSheet("Sdílet odkaz")
    const trigger = screen.getByRole("button", { name: "Sdílet odkaz", hidden: true })

    expect(within(dialog).getByRole("textbox", { name: "Odkaz na akci" })).toHaveValue(detailUrl)
    expect(within(dialog).getByRole("button", { name: "Kopírovat odkaz" })).toBeVisible()
    expect(targetNames(dialog)).toEqual(["Stáhnout obrázek", "Facebook", "WhatsApp", "E-mail"])
    // WhatsApp Web's link carries text only: say so instead of silently dropping the picture
    expect(within(dialog).getByText(/neumí poslat obrázek/)).toBeVisible()
    expect(within(dialog).getByRole("link", { name: "Facebook" })).toHaveAttribute(
      "href",
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(detailUrl)}`,
    )
    expect(within(dialog).getByRole("link", { name: "WhatsApp" })).toHaveAttribute(
      "href",
      expect.stringContaining("https://web.whatsapp.com/send?text="),
    )
    expect(within(dialog).getByRole("link", { name: "E-mail" })).toHaveAttribute(
      "href",
      expect.stringMatching(/^mailto:\?subject=Volejbal%20na%20Pankr%C3%A1ci&body=/),
    )
    // a mail client opens in place, a web page in a new tab
    expect(within(dialog).getByRole("link", { name: "E-mail" })).not.toHaveAttribute("target")
    expect(within(dialog).getByRole("link", { name: "Facebook" })).toHaveAttribute(
      "target",
      "_blank",
    )

    await user.keyboard("{Escape}")

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(trigger).toHaveFocus()
  })

  it("a computer whose system sheet takes files sends the picture in view (Windows, macOS)", async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    stubNavigator({ share, canShare: () => true })
    const { user, sheet: dialog } = await openSheet("Sdílet odkaz")

    expect(targetNames(dialog)).toEqual([
      "Poslat s obrázkem",
      "Stáhnout obrázek",
      "Facebook",
      "WhatsApp",
      "E-mail",
    ])
    expect(within(dialog).getByText(/pošlou jen odkaz s textem/)).toBeVisible()

    await user.click(within(dialog).getByRole("button", { name: "Poslat s obrázkem" }))

    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({ files: [expect.any(File)], title: "Volejbal na Pankráci" }),
    )
  })

  it("downloads the image picked by its dot", async () => {
    stubNavigator({})
    const { createObjectURL, click } = stubDownload()
    const { user, sheet: dialog } = await openSheet("Sdílet odkaz")

    await user.click(
      within(within(dialog).getByRole("radiogroup", { name: "Vybrat obrázek" })).getByRole(
        "radio",
        {
          name: "Story 9:16",
        },
      ),
    )
    await user.click(within(dialog).getByRole("button", { name: "Stáhnout obrázek" }))

    expect(createObjectURL).toHaveBeenCalledWith(story.file)
    expect(click).toHaveBeenCalled()
  })
})
