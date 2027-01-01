import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

type RecapCardProps = {
  /** A few words over the title: which chapter this is. */
  kicker?: string
  /** The one thing the card says. */
  title: ReactNode
  /** The cover's title is bigger than the others. */
  isCover?: boolean
  isCompactOnShortScreens?: boolean
  /** One sentence under it. */
  line?: ReactNode
  /** The card's picture: it takes all the room the text leaves. */
  visual?: ReactNode
  /** Under the sentence: the events. */
  children?: ReactNode
  /** The next step. */
  actions?: ReactNode
  /** The scene has a photo behind: the text then stands on the band's green, fading into it. */
  isOnPhoto?: boolean
}

/**
 * One card of the recap: the picture on top, then the title, one sentence and the next step at
 * the bottom, where the thumb is; on a phone turned sideways side by side. The text lets taps
 * through to the story's halves; the buttons and the events don't, so a tap just beside one
 * doesn't turn the card.
 */
export function RecapCard({
  kicker,
  title,
  isCover = false,
  isCompactOnShortScreens = false,
  line,
  visual,
  children,
  actions,
  isOnPhoto = false,
}: RecapCardProps) {
  return (
    <div className="pointer-events-none relative z-10 flex flex-1 flex-col motion-safe:duration-300 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-4 low-wide:flex-row [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
      <div
        className={cn(
          "flex flex-1 flex-col items-center justify-center px-5 pt-4 pb-6 low-wide:w-1/2 low-wide:flex-none",
          isCompactOnShortScreens &&
            "[@media(orientation:portrait)_and_(max-height:42rem)]:pt-1 [@media(orientation:portrait)_and_(max-height:42rem)]:pb-3",
        )}
      >
        {visual}
      </div>
      {isOnPhoto ? (
        <div
          aria-hidden
          className="h-[min(6rem,10dvh)] shrink-0 bg-linear-to-t from-hero to-transparent low-wide:hidden"
        />
      ) : null}
      <div
        className={cn(
          "flex flex-col gap-5 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] low-wide:w-1/2 low-wide:justify-center low-wide:pt-4",
          isOnPhoto && "bg-hero",
          isCompactOnShortScreens &&
            "[@media(orientation:portrait)_and_(max-height:42rem)]:gap-2 [@media(orientation:portrait)_and_(max-height:42rem)]:pb-[max(0.75rem,env(safe-area-inset-bottom))]",
        )}
      >
        <div
          className={cn(
            "flex flex-col gap-3",
            isCompactOnShortScreens &&
              "[@media(orientation:portrait)_and_(max-height:42rem)]:gap-1",
          )}
        >
          {kicker ? <p className="type-card-heading">{kicker}</p> : null}
          <h2 className={cn("text-balance", isCover ? "type-story-cover" : "type-story-title")}>
            {title}
          </h2>
          {line ? <p className="type-intro text-pretty">{line}</p> : null}
        </div>
        {children}
        {actions ? (
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
    </div>
  )
}
