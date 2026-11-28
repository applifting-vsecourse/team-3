import { useEffect, useMemo, useState } from "react"

import { photoOf, type PhotoSource } from "@/lib/image"

import {
  loadPhoto,
  renderShareImage,
  SHARE_IMAGE_KINDS,
  SHARE_IMAGE_SIZE,
  type ShareImageKind,
} from "@/features/events/lib/drawShareCard"
import {
  shareCardText,
  shareImageFileName,
  type ShareableEvent,
} from "@/features/events/lib/shareCard"

export type ShareImage = {
  kind: ShareImageKind
  /** „Příběh“, „Čtverec“, „Nálepka“ — the picker's caption and the file's name. */
  label: string
  /** The PNG, ready before any click: the Web Share API needs the click's activation. */
  file: File
  /** An object URL of the file, for the preview. */
  url: string
  width: number
  height: number
}

export const SHARE_IMAGE_LABEL: Record<ShareImageKind, string> = {
  story: "Příběh",
  square: "Čtverec",
  sticker: "Nálepka",
}

/** The biggest picture the photo has (the library's 960 px rather than its 480 px `src`). */
function largestSource(photo: PhotoSource | undefined): string | undefined {
  if (!photo?.srcSet) return photo?.src
  const candidates = photo.srcSet.split(",").map((entry) => {
    const [url = "", width = "0"] = entry.trim().split(/\s+/)
    return { url, width: Number.parseInt(width, 10) || 0 }
  })
  return candidates.sort((a, b) => b.width - a.width)[0]?.url ?? photo.src
}

/**
 * The event's share images, drawn once `isEnabled` (the sheet was opened) and kept after, so
 * reopening is instant. Undefined while drawing; an empty list where the browser can't draw
 * them — the sheet then offers the link alone.
 */
export function useShareImages(
  event: ShareableEvent,
  link: string,
  isEnabled: boolean,
): ShareImage[] | undefined {
  const text = useMemo(() => shareCardText(event, link), [event, link])
  const photoSrc = largestSource(photoOf(event))
  // the images change when what they show does, not with every refetch of the event
  const key = `${JSON.stringify(text)}|${photoSrc ?? ""}`
  const [result, setResult] = useState<{ key: string; images: ShareImage[] }>()

  useEffect(() => {
    if (!isEnabled) return
    let isCancelled = false
    const urls: string[] = []
    void (async () => {
      const photo = await loadPhoto(photoSrc)
      const images: ShareImage[] = []
      for (const kind of SHARE_IMAGE_KINDS) {
        const blob = await renderShareImage(kind, text, photo).catch(() => null)
        if (!blob || isCancelled) continue
        const label = SHARE_IMAGE_LABEL[kind]
        const file = new File([blob], shareImageFileName(text.title, label), { type: "image/png" })
        const url = URL.createObjectURL(file)
        urls.push(url)
        images.push({ kind, label, file, url, ...SHARE_IMAGE_SIZE[kind] })
      }
      if (!isCancelled) setResult({ key, images })
    })()
    return () => {
      isCancelled = true
      for (const url of urls) URL.revokeObjectURL(url)
    }
    // `key` stands for `text` and `photoSrc`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEnabled, key])

  return result?.key === key ? result.images : undefined
}
