import { useEffect, useEffectEvent, useMemo, useState } from "react"

import { categoryIconDataUrl } from "@/components/ActivityTile/categoryIconSvg"
import { photoOf, type PhotoSource } from "@/lib/image"

import {
  loadImage,
  loadMapSnippet,
  readTheme,
  renderShareImage,
  SHARE_IMAGE_KINDS,
  SHARE_IMAGE_SIZE,
  type ShareImageKind,
} from "@/features/events/lib/drawShareCard"
import {
  isMembersOnly,
  shareCardText,
  shareImageAlt,
  shareImageFileName,
  type ShareableEvent,
} from "@/features/events/lib/shareCard"

export type ShareImage = {
  kind: ShareImageKind
  /** „Nálepka“, „Story 9:16“, „Karta“ — the slide's caption and the file's name. */
  label: string
  /** Every line the image shows, for a screen reader. */
  alt: string
  /** The PNG, ready before any click: the Web Share API needs the click's activation. */
  file: File
  /** An object URL of the file, for the preview; revoked when the images go. */
  url: string
  width: number
  height: number
}

export const SHARE_IMAGE_LABEL: Record<ShareImageKind, string> = {
  sticker: "Nálepka",
  story: "Story 9:16",
  card: "Karta",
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
 * them — the sheet then offers the link alone. A members-only event shows only what its link
 * shows outside the group: no own photo, no map, no time or place (`shareCardText`).
 */
export function useShareImages(
  event: ShareableEvent,
  link: string,
  isEnabled: boolean,
): ShareImage[] | undefined {
  const text = useMemo(() => shareCardText(event, link), [event, link])
  const isHidden = isMembersOnly(event)
  // the library's photo of the activity says nothing the link doesn't
  const photoSrc = largestSource(
    photoOf({ activity: event.activity, imageKey: isHidden ? null : event.imageKey }),
  )
  const place = isHidden ? null : { lat: event.lat, lng: event.lng }
  // the images change when what they show does, not with every refetch of the event
  const key = JSON.stringify([text, photoSrc, place])
  const [result, setResult] = useState<{ key: string; images: ShareImage[] }>()

  const readContent = useEffectEvent(() => ({ text, photoSrc, place }))

  useEffect(() => {
    if (!isEnabled) return
    // read once at the start, so all the images show the same content as `key`
    const content = readContent()
    let isCancelled = false
    const urls: string[] = []
    void (async () => {
      const iconColor = readTheme().palette.onHero
      const [photo, map, icon] = await Promise.all([
        loadImage(content.photoSrc),
        content.place ? loadMapSnippet(content.place.lat, content.place.lng) : undefined,
        loadImage(categoryIconDataUrl(content.text.activityIcon, iconColor, 256)),
      ])
      const images: ShareImage[] = []
      for (const kind of SHARE_IMAGE_KINDS) {
        if (isCancelled) return
        const blob = await renderShareImage(kind, content.text, { photo, map, icon }).catch(
          () => null,
        )
        if (!blob || isCancelled) continue
        const label = SHARE_IMAGE_LABEL[kind]
        const file = new File([blob], shareImageFileName(content.text.title, label), {
          type: "image/png",
        })
        const url = URL.createObjectURL(file)
        urls.push(url)
        images.push({
          kind,
          label,
          alt: shareImageAlt(label, content.text),
          file,
          url,
          ...SHARE_IMAGE_SIZE[kind],
        })
      }
      if (!isCancelled) setResult({ key, images })
    })()
    return () => {
      isCancelled = true
      for (const url of urls) URL.revokeObjectURL(url)
    }
  }, [isEnabled, key])

  return result?.key === key ? result.images : undefined
}
