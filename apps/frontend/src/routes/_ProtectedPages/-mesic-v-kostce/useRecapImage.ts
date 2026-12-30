import { useEffect, useState } from "react"

import { activityPhoto } from "@/assets/activity-photos"

import { loadImage } from "@/features/events/lib/drawShareCard"
import type { Recap } from "@/features/recap/api/recapSchemas"
import { recapImageText } from "@/features/recap/lib/recapImageText"

import { drawRecapStory } from "./drawRecapStory"

export type RecapImage = { file: File; url: string }

/**
 * The picture to share, drawn before any click: the phone's share sheet opens only right from
 * one. Undefined while drawing, null where the browser can't draw it.
 */
export function useRecapImage(recap: Recap): RecapImage | null | undefined {
  const [image, setImage] = useState<RecapImage | null>()
  useEffect(() => {
    let isCancelled = false
    let url: string | undefined
    const draw = async () => {
      const slug = recap.topActivity?.activity.slug
      const photo = await loadImage(slug ? activityPhoto(slug)?.src : undefined)
      const blob = await drawRecapStory(recapImageText(recap), photo)
      if (isCancelled) return
      if (!blob) return setImage(null)
      url = URL.createObjectURL(blob)
      const name = `hobbyhub-v-kostce-${recap.period}.png`
      setImage({ file: new File([blob], name, { type: "image/png" }), url })
    }
    draw().catch(() => {
      if (!isCancelled) setImage(null)
    })
    return () => {
      isCancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [recap])
  return image
}
