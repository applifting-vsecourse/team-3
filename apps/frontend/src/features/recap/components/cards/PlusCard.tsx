import type { ReactNode } from "react"
import { UserPlus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCluster } from "@/features/recap/components/RecapCluster"
import { RecapPhoto } from "@/features/recap/components/RecapPhoto"
import { peopleMetLine, plusCardLine, type RecapPlusLimits } from "@/features/recap/lib/recapCopy"

// on short screens the ring is too small for three lines: only the number is drawn there, the
// words stay for a screen reader (and in the sentence under the title)
const PLUS_RING_LABEL =
  "text-[length:max(0.625rem,12cqmin)] leading-tight font-semibold [@container_(max-width:4rem)]:sr-only [@media(orientation:portrait)_and_(max-height:42rem)]:sr-only"

/**
 * The offer before sharing, on Free only: what Plus adds. The circles hold the photos of what I did
 * myself and the lime ring Plus's daily limit in Najdi parťáka, the plans' own number — never
 * a count of people, the app has no true one („až 50 denně“, on a low phone the number alone;
 * whose and where, the sentence says). Until the plans are read the ring has an icon.
 * The button opens the dialog (from the premium feature).
 */
export function PlusCard({
  recap,
  limits,
  action,
  onNext,
}: {
  recap: Recap
  /** From the plans; undefined until they are read. */
  limits: RecapPlusLimits | undefined
  action: ReactNode
  onNext: () => void
}) {
  return (
    <RecapCard
      isCompactOnShortScreens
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
          ringClassName="border-8 border-hero bg-primary text-primary-foreground md:border-4"
          // this card has the most under the picture: on a low phone the button, the price and
          // its note stay in sight
          className="max-w-[clamp(7rem,calc(100dvh-30.5rem),22rem)] md:max-w-[clamp(8rem,calc(100dvh-33rem),15rem)] [@media(orientation:portrait)_and_(max-height:42rem)]:max-w-[20dvh]"
        />
      }
      kicker="Co navíc s Plus · 4 ze 4"
      title="Koho oslovíš příště?"
      line={[peopleMetLine(recap), plusCardLine(limits)].filter(Boolean).join(" ")}
      actions={
        <div className="flex flex-col items-start gap-2">
          {action}
          <Button
            variant="outline"
            size="lg"
            className="min-h-11"
            onClick={onNext}
          >
            Pokračovat ke sdílení
          </Button>
        </div>
      }
    />
  )
}
