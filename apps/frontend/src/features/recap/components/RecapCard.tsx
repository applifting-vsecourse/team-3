import type { ReactNode } from "react"

import { activityPhoto } from "@/assets/activity-photos"

type RecapCardProps = {
  /** The one thing the card says. */
  title: string
  /** One sentence under it. */
  line?: ReactNode
  /** Over the title: the circles, a photo's empty room. */
  visual?: ReactNode
  /** Under the sentence: the events. */
  children?: ReactNode
  /** The next step. */
  actions?: ReactNode
  /** The photo of this activity over the whole card, under a shade of the band's green. */
  photoSlug?: string
}

/**
 * One card of the recap: the picture on top, then the title, one sentence and the next step at
 * the bottom, where the thumb is. The text lets taps through to the story's halves; the row of
 * buttons and the events don't, so a tap just beside one doesn't turn the card.
 */
export function RecapCard({ title, line, visual, children, actions, photoSlug }: RecapCardProps) {
  const photo = photoSlug ? activityPhoto(photoSlug) : undefined
  return (
    <>
      {photo ? (
        <div
          aria-hidden
          className="absolute inset-0 overflow-hidden"
        >
          <img
            src={photo.src}
            srcSet={photo.srcSet}
            sizes="(min-width: 48rem) 420px, 100vh"
            alt=""
            className="size-full object-cover contrast-110 saturate-86"
          />
          <div className="absolute inset-0 bg-linear-to-t from-hero from-35% to-hero/40" />
        </div>
      ) : null}
      <div className="pointer-events-none relative z-10 flex flex-1 flex-col justify-end gap-6 px-5 pt-4 pb-6 duration-300 animate-in fade-in-0 slide-in-from-bottom-4 motion-reduce:animate-none [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
        {visual ? <div className="flex flex-1 items-center justify-center">{visual}</div> : null}
        <div className="flex flex-col gap-3">
          <h2 className="type-title text-balance">{title}</h2>
          {line ? <p className="type-intro text-on-hero-muted">{line}</p> : null}
        </div>
        {children}
        {actions ? (
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
    </>
  )
}
