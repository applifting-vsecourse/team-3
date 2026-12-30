import { useEffect, useRef } from "react"

import type { PhotoChange } from "@/features/profile/api/profileUpload"

/** Saves the form from outside it; false when a field, the photo or the API refused. */
export type SaveProfile = () => Promise<boolean>

type Options = {
  save: SaveProfile
  photo: PhotoChange | undefined
  isPreparingPhoto: boolean
}

/**
 * `save` for whoever isn't stopped by the form's own disabled button: with a picked photo still
 * being made ready it waits for it, else the photo would be left out without a word. A photo
 * refused in the end (too big, broken) isn't saved over: the field says why.
 */
export function useSaveOnceReady({ save, photo, isPreparingPhoto }: Options): SaveProfile {
  const waiting = useRef<{ photo: PhotoChange | undefined; resolve: (saved: boolean) => void }>(
    null,
  )
  // after the render that brought the photo, so `save` is the one that has it
  useEffect(() => {
    if (isPreparingPhoto || !waiting.current) return
    const { photo: before, resolve } = waiting.current
    waiting.current = null
    if (photo === before) resolve(false)
    else void save().then(resolve)
  })
  return () =>
    isPreparingPhoto
      ? new Promise((resolve) => {
          waiting.current = { photo, resolve }
        })
      : save()
}
