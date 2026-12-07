import { toast } from "sonner"

/**
 * What the share sheet does (DESIGN.md › Share sheet). The Web Share API only from a click — it
 * needs the user's activation, so whatever it shares (the image) is ready before the click —
 * feature-detected, and closing the phone's sheet (AbortError) is no error. Every API has its
 * way out: no file sharing → the image is downloaded, no Clipboard API → the old copy command,
 * no Messenger app → Facebook's share page.
 */
export type ShareOutcome = "shared" | "cancelled" | "failed" | "unsupported"

const isAbort = (error: unknown): boolean =>
  error instanceof DOMException
    ? error.name === "AbortError"
    : (error as Error | undefined)?.name === "AbortError"

/** The phone's share sheet takes this file (an image to Instagram, WhatsApp, the gallery…). */
export function canShareFiles(file: File): boolean {
  try {
    return (
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [file] })
    )
  } catch {
    return false
  }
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
 * „Do příběhu“: the image alone through the phone's share sheet, where Instagram offers its story
 * (no text with it — Instagram drops a file that comes with text on some phones). Where files
 * can't be shared, the image is downloaded and the toast says where to go on.
 */
export async function shareToStory(file: File): Promise<ShareOutcome | "downloaded"> {
  if (!canShareFiles(file)) {
    downloadBlob(file, file.name)
    toast.success("Obrázek je stažený.", {
      description: "Přidej ho do příběhu z galerie nebo ze Stažených souborů.",
    })
    return "downloaded"
  }
  const outcome = await share({ files: [file] })
  if (outcome === "failed") {
    toast.error("Obrázek se nepodařilo sdílet.", {
      description: "Stáhni si ho a přidej ho do příběhu z galerie, nebo zkopíruj odkaz.",
    })
  }
  return outcome
}

/**
 * „Poslat s obrázkem“: the image in view with the message and the link through the phone's share
 * sheet, so what the preview shows is what arrives (WhatsApp, Messenger, Messages and the rest
 * take the picture; a link target of ours could only ever send text). The link is in the text
 * too: some apps drop `url` when a file comes with it. Where the sheet can't take the file the
 * caller doesn't offer this (`shareTargetIds`), so it is never a silent downgrade to a link.
 */
export async function shareImageWithLink({
  file,
  title,
  text,
  url,
}: {
  file: File
  title: string
  text: string
  url: string
}): Promise<ShareOutcome> {
  const data: ShareData = { files: [file], title, text: `${text}\n${url}` }
  let canShare: boolean
  try {
    canShare = typeof navigator.share === "function" && navigator.canShare?.(data) === true
  } catch {
    canShare = false
  }
  const outcome = canShare ? await share(data) : "unsupported"
  // the file alone passed `canShareFiles`, with the text it didn't: never a button that does nothing
  if (outcome === "failed" || outcome === "unsupported") {
    toast.error("Sdílení se nepodařilo. Stáhni obrázek nebo zkopíruj odkaz.")
  }
  return outcome
}

/** „Další“: the link through the system's share sheet. */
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

/** The old way to copy, where the Clipboard API is missing or refused (an older WebView). */
function copyWithCommand(text: string): boolean {
  const field = document.createElement("textarea")
  field.value = text
  field.setAttribute("readonly", "")
  field.style.position = "fixed"
  field.style.opacity = "0"
  // inside the open dialog: its focus trap would take the focus (and the selection) back
  const host = document.activeElement?.closest('[role="dialog"]') ?? document.body
  host.append(field)
  field.select()
  try {
    return typeof document.execCommand === "function" && document.execCommand("copy")
  } catch {
    return false
  } finally {
    field.remove()
  }
}

/** Copies the link and says so (DESIGN.md › Toast: text only). */
export async function copyLink(url: string): Promise<boolean> {
  let isCopied = false
  try {
    if (typeof navigator.clipboard?.writeText === "function") {
      await navigator.clipboard.writeText(url)
      isCopied = true
    }
  } catch {
    // refused (no permission, not a secure context): the old way below
  }
  if (!isCopied) isCopied = copyWithCommand(url)
  if (isCopied) toast.success("Odkaz je zkopírovaný.")
  else toast.error("Odkaz se nepodařilo zkopírovat.")
  return isCopied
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

/**
 * Opens an app by its own link (Messenger's `fb-messenger://`) and, where nothing took it — the
 * page is still in front after a moment — the web page instead. Popups blocked too: a toast.
 */
export function openAppOrWeb(
  appUrl: string,
  webUrl: string,
  {
    navigate = (url: string) => window.location.assign(url),
    timeoutMs = 1500,
  }: { navigate?: (url: string) => void; timeoutMs?: number } = {},
): void {
  let hasLeft = false
  const onLeave = () => {
    if (document.visibilityState === "hidden") hasLeft = true
  }
  document.addEventListener("visibilitychange", onLeave)
  window.addEventListener("pagehide", onLeave)
  navigate(appUrl)
  window.setTimeout(() => {
    document.removeEventListener("visibilitychange", onLeave)
    window.removeEventListener("pagehide", onLeave)
    if (hasLeft || document.visibilityState === "hidden") return
    const opened = window.open(webUrl, "_blank")
    if (opened) opened.opener = null
    else toast.error("Aplikaci se nepodařilo otevřít. Zkopíruj odkaz.")
  }, timeoutMs)
}

// %20 for a space, not URLSearchParams' „+“, which WhatsApp and mail clients show as is
const query = (params: Record<string, string>) =>
  Object.entries(params)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&")

/** The networks' own share links: the link and the message, nothing else (no SDK, no tracking). */
export const shareTargets = {
  /** Opens the app on a phone. */
  whatsApp: (text: string, url: string) => `https://wa.me/?${query({ text: `${text} ${url}` })}`,
  /** WhatsApp Web on a computer (wa.me there only asks to download the app). */
  whatsAppWeb: (text: string, url: string) =>
    `https://web.whatsapp.com/send?${query({ text: `${text} ${url}` })}`,
  facebook: (url: string) => `https://www.facebook.com/sharer/sharer.php?${query({ u: url })}`,
  /** The Messenger app; without it `facebook` is the way. */
  messenger: (url: string) => `fb-messenger://share/?${query({ link: url })}`,
  /** „?&body=“ is read by both iOS (`&body`) and Android (`?body`). */
  sms: (text: string, url: string) => `sms:?&${query({ body: `${text} ${url}` })}`,
  email: (subject: string, text: string, url: string) =>
    `mailto:?${query({ subject, body: `${text}\n\n${url}` })}`,
}

export type SharePlatform = "mobile" | "desktop"

export type ShareTargetId =
  | "send"
  | "story"
  | "whatsApp"
  | "messenger"
  | "sms"
  | "facebook"
  | "copy"
  | "download"
  | "more"
  | "email"

/**
 * Strava's „Share to“ row, in its order. On a phone whose share sheet takes the image: „Poslat s
 * obrázkem“ first (the sheet lists the apps and sends the picture, the message and the link),
 * then the story, the link and the file — the app buttons that follow are left out, because
 * their links carry text only and would send less than the preview shows. Where the sheet can't
 * take a file, the apps' links, the link, the file and the system's sheet; on a computer only
 * what works there — no story, no app links, no SMS. „Kopírovat odkaz“ is the dialog's link
 * field there.
 */
export function shareTargetIds(
  platform: SharePlatform,
  {
    hasImage,
    canShareLink: hasShareSheet,
    canShareImage = false,
  }: { hasImage: boolean; canShareLink: boolean; canShareImage?: boolean },
): ShareTargetId[] {
  if (platform === "mobile" && hasImage && canShareImage) {
    return ["send", "story", "copy", "download"]
  }
  const ids: (ShareTargetId | false)[] =
    platform === "mobile"
      ? [
          hasImage && "story",
          "whatsApp",
          "messenger",
          "sms",
          "facebook",
          "copy",
          hasImage && "download",
          hasShareSheet && "more",
        ]
      : // a computer whose system sheet takes the file (Windows, macOS) sends the picture too:
        // the WhatsApp, Facebook and e-mail links only ever carry text
        [
          hasImage && canShareImage && "send",
          hasImage && "download",
          "facebook",
          "whatsApp",
          "email",
        ]
  return ids.filter((id): id is ShareTargetId => id !== false)
}
