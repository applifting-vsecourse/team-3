import type { RecapActivity } from "@/features/recap/api/recapSchemas"

import { RecapPhoto } from "./RecapPhoto"

/**
 * The photo of a dark card, behind the strips and the text. The shade on top carries the header;
 * the text brings its own solid ground (`RecapCard`), so no photo decides what can be read.
 */
export function RecapBackdrop({ activity }: { activity: RecapActivity }) {
  return (
    <div
      aria-hidden
      className="absolute inset-x-0 top-0 h-7/10 overflow-hidden low-wide:h-full low-wide:w-1/2"
    >
      <RecapPhoto
        activity={activity}
        sizes="(min-width: 48rem) 720px, 110vh"
        className="motion-safe:duration-500 motion-safe:animate-in motion-safe:fade-in"
        isOnHero
      />
      <div className="absolute inset-x-0 top-0 h-40 bg-linear-to-b from-hero/90 via-hero/80 via-50% to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t from-hero to-transparent low-wide:hidden" />
    </div>
  )
}
