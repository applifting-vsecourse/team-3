import { toast } from "sonner"

/**
 * What the share sheet does (DESIGN.md › Share sheet). The Web Share API only from a click — it
 * needs the user's activation, so whatever it shares (the image) is ready before the click —
 * feature-detected, and closing the phone's sheet (AbortError) is no error.
 */
export type ShareOutcome = "shared" | "cancelled" | "failed" | "unsupported"

const isAbort = (error: unknown): boolean =>
  error instanceof DOMException
    ? error.name === "AbortError"
    : (error as Error)?.name === "AbortError"

/** The phone's share sheet takes this file (an image to Instagram, WhatsApp, the gallery…). */
export function canShareFiles(file: File): boolean {
  return (
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  )
}

/** The system's own share sheet exists (with a link, not a file). */
export const canShareLink = (): boolean => typeof navigator.share === "function"

async function share(data: ShareData): Promise<ShareOutcome> {
  try {
    await navigator.share(data)
    return "shared"
  } catch (error) {
    return isAbort(error) ? "cancelled" : "failed"
  }
}

/**
 * The image through the phone's share sheet. Unsupported or failed, the sheet's other actions
 * stay (save the image, copy the link) — the toast points at them.
 */
export async function shareImageFile(
  file: File,
  { title, text }: { title: string; text: string },
): Promise<ShareOutcome> {
  if (!canShareFiles(file)) return "unsupported"
  const outcome = await share({ files: [file], title, text })
  if (outcome === "failed") {
    toast.error("Obrázek se nepodařilo sdílet.", {
      description: "Ulož si ho a sdílej ho z galerie, nebo zkopíruj odkaz.",
    })
  }
  return outcome
}

/** The link through the system's share sheet („Další…“). */
export async function shareLink(data: {
  title: string
  text: string
  url: string
}): Promise<ShareOutcome> {
  if (!canShareLink()) return "unsupported"
  const outcome = await share(data)
  if (outcome === "failed") toast.error("Sdílení se nepodařilo. Zkopíruj odkaz.")
  return outcome
}

/** Copies the link and says so (DESIGN.md › Toast: text only). */
export async function copyLink(url: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(url)
    toast.success("Odkaz je zkopírovaný.")
    return true
  } catch {
    toast.error("Odkaz se nepodařilo zkopírovat.")
    return false
  }
}

/** Saves the image as a file — the phone puts it in Downloads or offers it to Photos. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const href = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = href
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  // after the browser has taken the file
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

// %20 for a space, not URLSearchParams' „+“, which WhatsApp and mail clients show as is
const query = (params: Record<string, string>) =>
  Object.entries(params)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&")

/** The networks' own share pages: the link and the message, nothing else (no SDK, no tracking). */
export const shareTargets = {
  whatsApp: (text: string, url: string) => `https://wa.me/?${query({ text: `${text} ${url}` })}`,
  facebook: (url: string) => `https://www.facebook.com/sharer/sharer.php?${query({ u: url })}`,
  x: (text: string, url: string) => `https://x.com/intent/tweet?${query({ text, url })}`,
  email: (subject: string, text: string, url: string) =>
    `mailto:?${query({ subject, body: `${text}\n\n${url}` })}`,
}
