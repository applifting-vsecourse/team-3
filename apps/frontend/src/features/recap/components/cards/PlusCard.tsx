import type { ReactNode } from "react"
import { UserPlus } from "lucide-react"

import { cn } from "@/lib/utils"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCluster } from "@/features/recap/components/RecapCluster"
import { RecapPhoto } from "@/features/recap/components/RecapPhoto"
import { plusCardLine, type RecapPlusLimits } from "@/features/recap/lib/recapCopy"

// on a low phone the ring is too small for three lines: only the number is drawn there, the
// words stay for a screen reader (and in the sentence under the title)
const PLUS_RING_LABEL =
  "text-[length:max(0.625rem,12cqmin)] leading-tight font-semibold [@media(orientation:portrait)_and_(max-height:42rem)]:sr-only"

/**
 * The last card, on Free only: what Plus adds. The circles hold the photos of what I did
 * myself and the lime ring Plus's daily limit in Najdi parťáka, the plans' own number — never
 * a count of people, the app has no true one („až 50 denně“, on a low phone the number alone;
 * whose and where, the sentence says). Until the plans are read the ring has an icon.
 * The button opens the dialog (from the premium feature).
 */
export function PlusCard({
  recap,
  limits,
  action,
}: {
  recap: Recap
  /** From the plans; undefined until they are read. */
  limits: RecapPlusLimits | undefined
  action: ReactNode
}) {
  const { organizing } = recap
  return (
    <RecapCard
      visual={
        <RecapCluster
          dots={recap.activities.map(({ activity }) => (
            <RecapPhoto
              key={activity.id}
              activity={activity}
              sizes="(min-width: 48rem) 300px, 75vw"
            />
          ))}
          ring={
            limits ? (
              // sized by the ring itself: the story's big number is larger than this circle on
              // a small phone, and the ring cuts what doesn't fit
              <span className="[container-type:size] absolute inset-0 flex flex-col items-center justify-center">
                <span className={PLUS_RING_LABEL}>až</span>{" "}
                <span
                  className={cn(
                    "font-heading leading-none font-extrabold",
                    limits.partnersPerDay.plus > 99
                      ? "text-[length:max(1.125rem,30cqmin)]"
                      : "text-[length:max(1.25rem,40cqmin)]",
                  )}
                >
                  {limits.partnersPerDay.plus}
                </span>{" "}
                <span className={PLUS_RING_LABEL}>denně</span>
              </span>
            ) : (
              <UserPlus
                aria-hidden
                className="size-1/2"
                strokeWidth={1.5}
              />
            )
          }
          ringClassName="border-8 border-hero bg-primary text-primary-foreground"
          // this card has the most under the picture: on a low phone the button, the price and
          // its note stay in sight
          className="[@media(orientation:portrait)_and_(max-height:42rem)]:max-w-[32dvh]"
        />
      }
      title="Co navíc s Plus"
      line={plusCardLine(
        limits,
        // only the events topping could have helped: the public ones
        organizing ? { unfilled: organizing.toppable } : null,
      )}
      actions={action}
    />
  )
}
