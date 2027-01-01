import { useEffect, useRef } from "react"

import type { PhotoChange } from "@/features/profile/api/profileUpload"

export type SaveProfile = {
  /** A photo can fail while the question covers its error. */
  onAsk: () => void
  /** False when a field, the photo or the API refused. */
  save: () => Promise<boolean>
}

type Options = {
  save: SaveProfile["save"]
  photo: PhotoChange | undefined
  isPreparingPhoto: boolean
}

/**
 * `save` for whoever isn't stopped by the form's own disabled button: with a picked photo still
 * being made ready it waits for it, else the photo would be left out without a word. A photo
 * refused in the end (too big, broken) isn't saved over: the field says why.
 */
export function useSaveOnceReady({ save, photo, isPreparingPhoto }: Options): SaveProfile {
  const pendingOnOpen = useRef<{ photo: PhotoChange | undefined } | null>(null)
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
  return {
    onAsk: () => {
      pendingOnOpen.current = isPreparingPhoto ? { photo } : null
    },
    save: () => {
      if (isPreparingPhoto) {
        return new Promise<boolean>((resolve) => {
          waiting.current = { photo, resolve }
        })
      }
      // Finished before the click, but behind the dialog: show the refusal first. The next
      // question starts fresh, so the other changes can still be saved without the photo.
      if (pendingOnOpen.current && photo === pendingOnOpen.current.photo) {
        return Promise.resolve(false)
      }
      return save()
    },
  }
}
