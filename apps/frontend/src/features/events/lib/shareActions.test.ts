import { toast } from "sonner"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  canShareLink,
  copyLink,
  shareImageFile,
  shareLink,
  shareTargets,
} from "@/features/events/lib/shareActions"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const file = new File(["png"], "hobbyhub-volejbal-pribeh.png", { type: "image/png" })
const message = { title: "Volejbal", text: "Volejbal – pá 23. 10. Přidáš se? https://x.cz/akce/e1" }

function stubShare({ canShare, share }: { canShare: boolean; share: () => Promise<void> }) {
  const spy = vi.fn(share)
  vi.stubGlobal("navigator", { ...navigator, share: spy, canShare: vi.fn(() => canShare) })
  return spy
}

describe("shareImageFile", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it("shares the image as a file where the phone can take it", async () => {
    const share = stubShare({ canShare: true, share: () => Promise.resolve() })

    expect(await shareImageFile(file, message)).toBe("shared")
    expect(share).toHaveBeenCalledWith({ files: [file], ...message })
  })

  it("doesn't call the share sheet where files can't be shared", async () => {
    const share = stubShare({ canShare: false, share: () => Promise.resolve() })

    expect(await shareImageFile(file, message)).toBe("unsupported")
    expect(share).not.toHaveBeenCalled()
  })

  it("takes closing the share sheet (AbortError) as no error", async () => {
    stubShare({
      canShare: true,
      share: () => Promise.reject(new DOMException("Share canceled", "AbortError")),
    })

    expect(await shareImageFile(file, message)).toBe("cancelled")
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("points to the other actions when sharing fails", async () => {
    stubShare({
      canShare: true,
      share: () => Promise.reject(new DOMException("No activation", "NotAllowedError")),
    })

    expect(await shareImageFile(file, message)).toBe("failed")
    expect(toast.error).toHaveBeenCalledWith("Obrázek se nepodařilo sdílet.", {
      description: "Ulož si ho a sdílej ho z galerie, nebo zkopíruj odkaz.",
    })
  })
})

describe("shareLink", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it("is unsupported without the Web Share API", async () => {
    vi.stubGlobal("navigator", { ...navigator, share: undefined })

    expect(canShareLink()).toBe(false)
    expect(await shareLink({ ...message, url: "https://x.cz/akce/e1" })).toBe("unsupported")
  })

  it("opens the system's share sheet with the link", async () => {
    const share = stubShare({ canShare: true, share: () => Promise.resolve() })
    const data = { ...message, url: "https://x.cz/akce/e1" }

    expect(await shareLink(data)).toBe("shared")
    expect(share).toHaveBeenCalledWith(data)
  })
})

describe("copyLink", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it("copies the link and says so", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } })

    expect(await copyLink("https://x.cz/akce/e1")).toBe(true)
    expect(writeText).toHaveBeenCalledWith("https://x.cz/akce/e1")
    expect(toast.success).toHaveBeenCalledWith("Odkaz je zkopírovaný.")
  })

  it("says when the clipboard refuses", async () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    })

    expect(await copyLink("https://x.cz/akce/e1")).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Odkaz se nepodařilo zkopírovat.")
  })
})

describe("shareTargets", () => {
  const url = "https://hobbyhub.cz/akce/e1"

  it("sends the message and the link, spaces as %20", () => {
    expect(shareTargets.whatsApp("Přidáš se?", url)).toBe(
      "https://wa.me/?text=P%C5%99id%C3%A1%C5%A1%20se%3F%20https%3A%2F%2Fhobbyhub.cz%2Fakce%2Fe1",
    )
    expect(shareTargets.facebook(url)).toBe(
      "https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fhobbyhub.cz%2Fakce%2Fe1",
    )
    expect(shareTargets.x("Volejbal", url)).toBe(
      "https://x.com/intent/tweet?text=Volejbal&url=https%3A%2F%2Fhobbyhub.cz%2Fakce%2Fe1",
    )
    expect(shareTargets.email("Volejbal", "Přidáš se?", url)).toBe(
      "mailto:?subject=Volejbal&body=P%C5%99id%C3%A1%C5%A1%20se%3F%0A%0Ahttps%3A%2F%2Fhobbyhub.cz%2Fakce%2Fe1",
    )
  })
})
