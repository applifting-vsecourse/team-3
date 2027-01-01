import { useEffect, useState } from "react"

import { activityPhoto } from "@/assets/activity-photos"

import { loadImage } from "@/features/events/lib/drawShareCard"
import type { Recap } from "@/features/recap/api/recapSchemas"
import { recapImageText } from "@/features/recap/lib/recapImageText"

import { drawRecapStory } from "./drawRecapStory"

export type RecapImage = { file: File; url: string }

/**
 * The picture to share, drawn before any click: the phone's share sheet opens only right from
 * one; another `attempt` draws it again. Undefined while drawing, null where the browser can't draw it.
 */
export function useRecapImage(recap: Recap, attempt: number): RecapImage | null | undefined {
  const [image, setImage] = useState<RecapImage | null>()
  useEffect(() => {
    let isCancelled = false
    let url: string | undefined
    const draw = async () => {
      const slug = recap.activities[0]?.activity.slug
      const found = slug ? activityPhoto(slug) : undefined
      // the last of the set is the widest: the picture is 1080 px wide
      const photo = await loadImage(found?.srcSet.split(", ").at(-1)?.split(" ")[0])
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
  }, [recap, attempt])
  return image
}
