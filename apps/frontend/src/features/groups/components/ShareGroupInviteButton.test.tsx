import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ShareGroupInviteButton } from "@/features/groups/components/ShareGroupInviteButton"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const groupUrl = `${window.location.origin}/skupiny/g1`
const shareData = {
  title: "Florbal Podvinný mlýn",
  text: "Pojď do skupiny Florbal Podvinný mlýn na HobbyHubu.",
  url: groupUrl,
}

const renderButton = () =>
  render(
    <ShareGroupInviteButton
      path="/skupiny/g1"
      name="Florbal Podvinný mlýn"
      variant="default"
    />,
  )

// QA-15: „Pozvat do skupiny“ only copied the link, next to „Kopírovat odkaz“ on the same screen
describe("ShareGroupInviteButton", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it("opens the share sheet with the invite, on desktop too, and copies nothing", async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    const writeText = vi.fn()
    vi.stubGlobal("navigator", { ...navigator, share, clipboard: { writeText } })
    renderButton()

    await userEvent.click(screen.getByRole("button", { name: "Sdílet pozvánku" }))

    expect(share).toHaveBeenCalledWith(shareData)
    expect(writeText).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("a dismissed share sheet is no error and no copy", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("dismissed", "AbortError"))
    const writeText = vi.fn()
    vi.stubGlobal("navigator", { ...navigator, share, clipboard: { writeText } })
    renderButton()

    await userEvent.click(screen.getByRole("button", { name: "Sdílet pozvánku" }))

    expect(writeText).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("a share sheet the browser refuses: copies the link and says so", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("no", "NotAllowedError"))
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { ...navigator, share, clipboard: { writeText } })
    renderButton()

    await userEvent.click(screen.getByRole("button", { name: "Sdílet pozvánku" }))

    expect(writeText).toHaveBeenCalledWith(groupUrl)
    expect(toast.success).toHaveBeenCalledWith("Odkaz je zkopírovaný.")
  })

  it("without a share sheet: copies the link and says so", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { ...navigator, share: undefined, clipboard: { writeText } })
    renderButton()

    await userEvent.click(screen.getByRole("button", { name: "Sdílet pozvánku" }))

    expect(writeText).toHaveBeenCalledWith(groupUrl)
    expect(toast.success).toHaveBeenCalledWith("Odkaz je zkopírovaný.")
  })
})
