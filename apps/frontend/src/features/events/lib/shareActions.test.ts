import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  canShareFiles,
  canShareLink,
  copyLink,
  openAppOrWeb,
  shareImageWithLink,
  shareLink,
  shareTargetIds,
  shareTargets,
  shareToStory,
} from "@/features/events/lib/shareActions"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const file = new File(["png"], "hobbyhub-volejbal-story-9-16.png", { type: "image/png" })
const message = { title: "Volejbal", text: "Volejbal – pá 23. 10. Přidáš se? https://x.cz/akce/e1" }

function stubShare({ canShare, share }: { canShare: boolean; share: () => Promise<void> }) {
  const spy = vi.fn(share)
  vi.stubGlobal("navigator", { ...navigator, share: spy, canShare: vi.fn(() => canShare) })
  return spy
}

/** jsdom has no object URLs; the download is a click on a link. */
function stubDownload() {
  const createObjectURL = vi.fn(() => "blob:download")
  const revokeObjectURL = vi.fn()
  Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true })
  Object.defineProperty(URL, "revokeObjectURL", { value: revokeObjectURL, configurable: true })
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined)
  return { createObjectURL, revokeObjectURL, click }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe("shareToStory", () => {
  it("shares the image alone as a file where the phone can take it", async () => {
    const share = stubShare({ canShare: true, share: () => Promise.resolve() })

    expect(await shareToStory(file)).toBe("shared")
    expect(share).toHaveBeenCalledWith({ files: [file] })
  })

  it("downloads the image and says where to go on where files can't be shared", async () => {
    vi.useFakeTimers()
    const share = stubShare({ canShare: false, share: () => Promise.resolve() })
    const { createObjectURL, revokeObjectURL, click } = stubDownload()

    expect(await shareToStory(file)).toBe("downloaded")
    expect(share).not.toHaveBeenCalled()
    expect(createObjectURL).toHaveBeenCalledWith(file)
    expect(click).toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalledWith("Obrázek je stažený.", {
      description: "Přidej ho do příběhu z galerie nebo ze Stažených souborů.",
    })
    // no leak: the file's URL goes once the browser has it
    vi.advanceTimersByTime(1000)
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:download")
  })

  it("downloads where the browser has no Web Share API at all", async () => {
    vi.stubGlobal("navigator", { ...navigator, share: undefined, canShare: undefined })
    stubDownload()

    expect(canShareFiles(file)).toBe(false)
    expect(await shareToStory(file)).toBe("downloaded")
  })

  it("takes closing the share sheet (AbortError) as no error", async () => {
    stubShare({
      canShare: true,
      share: () => Promise.reject(new DOMException("Share canceled", "AbortError")),
    })

    expect(await shareToStory(file)).toBe("cancelled")
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("points to the other targets when sharing fails", async () => {
    stubShare({
      canShare: true,
      share: () => Promise.reject(new DOMException("No activation", "NotAllowedError")),
    })

    expect(await shareToStory(file)).toBe("failed")
    expect(toast.error).toHaveBeenCalledWith("Obrázek se nepodařilo sdílet.", {
      description: "Stáhni si ho a přidej ho do příběhu z galerie, nebo zkopíruj odkaz.",
    })
  })

  it("takes a canShare that throws as no file sharing", () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      share: vi.fn(),
      canShare: () => {
        throw new TypeError("bad data")
      },
    })

    expect(canShareFiles(file)).toBe(false)
  })
})

describe("shareLink", () => {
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

  it("ignores an AbortError", async () => {
    stubShare({
      canShare: true,
      share: () => Promise.reject(Object.assign(new Error("closed"), { name: "AbortError" })),
    })

    expect(await shareLink({ ...message, url: "https://x.cz/akce/e1" })).toBe("cancelled")
    expect(toast.error).not.toHaveBeenCalled()
  })
})

describe("shareImageWithLink", () => {
  const data = {
    file,
    title: "Volejbal",
    text: "Volejbal – pá 23. 10. Přidáš se?",
    url: "https://x.cz/akce/e1",
  }

  it("sends the picture with the message and the link in its text", async () => {
    const share = stubShare({ canShare: true, share: () => Promise.resolve() })

    expect(await shareImageWithLink(data)).toBe("shared")
    expect(share).toHaveBeenCalledWith({
      files: [file],
      title: "Volejbal",
      text: "Volejbal – pá 23. 10. Přidáš se?\nhttps://x.cz/akce/e1",
    })
  })

  it("is unsupported, sends nothing and says what to do, where the sheet can't take the file with the text", async () => {
    const share = stubShare({ canShare: false, share: () => Promise.resolve() })

    expect(await shareImageWithLink(data)).toBe("unsupported")
    expect(share).not.toHaveBeenCalled()
    // never a button that silently does nothing (review #657)
    expect(toast.error).toHaveBeenCalledWith(
      "Sdílení se nepodařilo. Stáhni obrázek nebo zkopíruj odkaz.",
    )
  })

  it("is unsupported without the Web Share API or when canShare throws", async () => {
    vi.stubGlobal("navigator", { ...navigator, share: undefined })
    expect(await shareImageWithLink(data)).toBe("unsupported")

    vi.stubGlobal("navigator", {
      ...navigator,
      share: vi.fn(),
      canShare: () => {
        throw new TypeError("no files")
      },
    })
    expect(await shareImageWithLink(data)).toBe("unsupported")
  })

  it("takes closing the sheet as no error and says when sharing fails", async () => {
    stubShare({
      canShare: true,
      share: () => Promise.reject(Object.assign(new Error("closed"), { name: "AbortError" })),
    })
    expect(await shareImageWithLink(data)).toBe("cancelled")
    expect(toast.error).not.toHaveBeenCalled()

    stubShare({ canShare: true, share: () => Promise.reject(new Error("denied")) })
    expect(await shareImageWithLink(data)).toBe("failed")
    expect(toast.error).toHaveBeenCalled()
  })
})

describe("copyLink", () => {
  let execCommand: ReturnType<typeof vi.fn<(command: string) => boolean>>

  beforeEach(() => {
    execCommand = vi.fn<(command: string) => boolean>(() => true)
    Object.defineProperty(document, "execCommand", { value: execCommand, configurable: true })
  })

  it("copies the link and says so", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } })

    expect(await copyLink("https://x.cz/akce/e1")).toBe(true)
    expect(writeText).toHaveBeenCalledWith("https://x.cz/akce/e1")
    expect(execCommand).not.toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalledWith("Odkaz je zkopírovaný.")
  })

  it("copies the old way without the Clipboard API", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined })

    expect(await copyLink("https://x.cz/akce/e1")).toBe(true)
    expect(execCommand).toHaveBeenCalledWith("copy")
    expect(document.querySelector("textarea")).toBeNull()
    expect(toast.success).toHaveBeenCalledWith("Odkaz je zkopírovaný.")
  })

  it("copies the old way when the clipboard refuses", async () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    })

    expect(await copyLink("https://x.cz/akce/e1")).toBe(true)
    expect(execCommand).toHaveBeenCalledWith("copy")
  })

  it("says when neither way copies", async () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    })
    execCommand.mockReturnValue(false)

    expect(await copyLink("https://x.cz/akce/e1")).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Odkaz se nepodařilo zkopírovat.")
  })
})

describe("openAppOrWeb", () => {
  const app = "fb-messenger://share/?link=x"
  const web = "https://www.facebook.com/sharer/sharer.php?u=x"

  it("opens the app, and the web page when nothing took the link", () => {
    vi.useFakeTimers()
    const navigate = vi.fn()
    const opened = { opener: window } as unknown as Window
    const open = vi.spyOn(window, "open").mockReturnValue(opened)

    openAppOrWeb(app, web, { navigate })
    expect(navigate).toHaveBeenCalledWith(app)
    expect(open).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1500)
    expect(open).toHaveBeenCalledWith(web, "_blank")
    expect(opened.opener).toBeNull()
  })

  it("stays when the app took it (the page went to the background)", () => {
    vi.useFakeTimers()
    const open = vi.spyOn(window, "open")
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible")

    openAppOrWeb(app, web, { navigate: () => undefined })
    visibility.mockReturnValue("hidden")
    document.dispatchEvent(new Event("visibilitychange"))
    visibility.mockReturnValue("visible")
    vi.advanceTimersByTime(1500)

    expect(open).not.toHaveBeenCalled()
  })

  it("says so when the browser blocks the web page too", () => {
    vi.useFakeTimers()
    vi.spyOn(window, "open").mockReturnValue(null)

    openAppOrWeb(app, web, { navigate: () => undefined })
    vi.advanceTimersByTime(1500)

    expect(toast.error).toHaveBeenCalledWith("Aplikaci se nepodařilo otevřít. Zkopíruj odkaz.")
  })
})

describe("shareTargets", () => {
  const url = "https://hobbyhub.cz/akce/e1"
  const encodedUrl = "https%3A%2F%2Fhobbyhub.cz%2Fakce%2Fe1"

  it("sends the message and the link, spaces as %20", () => {
    expect(shareTargets.whatsApp("Přidáš se?", url)).toBe(
      `https://wa.me/?text=P%C5%99id%C3%A1%C5%A1%20se%3F%20${encodedUrl}`,
    )
    expect(shareTargets.whatsAppWeb("Přidáš se?", url)).toBe(
      `https://web.whatsapp.com/send?text=P%C5%99id%C3%A1%C5%A1%20se%3F%20${encodedUrl}`,
    )
    expect(shareTargets.facebook(url)).toBe(
      `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    )
    expect(shareTargets.messenger(url)).toBe(`fb-messenger://share/?link=${encodedUrl}`)
    expect(shareTargets.sms("Přidáš se?", url)).toBe(
      `sms:?&body=P%C5%99id%C3%A1%C5%A1%20se%3F%20${encodedUrl}`,
    )
    expect(shareTargets.email("Volejbal", "Přidáš se?", url)).toBe(
      `mailto:?subject=Volejbal&body=P%C5%99id%C3%A1%C5%A1%20se%3F%0A%0A${encodedUrl}`,
    )
  })
})

describe("shareTargetIds", () => {
  it("offers a phone the apps first, then the link, the file and the system's sheet", () => {
    expect(shareTargetIds("mobile", { hasImage: true, canShareLink: true })).toEqual([
      "story",
      "whatsApp",
      "messenger",
      "sms",
      "facebook",
      "copy",
      "download",
      "more",
    ])
  })

  it("puts „Poslat s obrázkem“ first on a phone that can send the picture, the apps stay (#511)", () => {
    const ids = shareTargetIds("mobile", {
      hasImage: true,
      canShareLink: true,
      canShareImage: true,
    })

    expect(ids).toEqual([
      "send",
      "story",
      "whatsApp",
      "messenger",
      "sms",
      "facebook",
      "copy",
      "download",
      "more",
    ])
  })

  it("leaves out what a phone can't do", () => {
    expect(shareTargetIds("mobile", { hasImage: false, canShareLink: false })).toEqual([
      "whatsApp",
      "messenger",
      "sms",
      "facebook",
      "copy",
    ])
  })

  it("offers a computer no app-only targets", () => {
    const ids = shareTargetIds("desktop", { hasImage: true, canShareLink: true })

    expect(ids).toEqual(["download", "facebook", "whatsApp", "email"])
    expect(
      shareTargetIds("desktop", { hasImage: true, canShareLink: true, canShareImage: true }),
    ).toEqual(["send", "download", "facebook", "whatsApp", "email"])
    for (const appOnly of ["story", "messenger", "sms", "more"] as const) {
      expect(ids).not.toContain(appOnly)
    }
  })
})
