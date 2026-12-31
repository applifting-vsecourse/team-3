import {
  Armchair,
  CalendarHeart,
  Compass,
  Handshake,
  Megaphone,
  Moon,
  PartyPopper,
  Rocket,
  Share2,
  Sunrise,
  UsersRound,
  type LucideIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"

import type { Recap, RecapPersona } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCluster } from "@/features/recap/components/RecapCluster"
import { RecapPhoto } from "@/features/recap/components/RecapPhoto"
import {
  inPeriod,
  missedSentence,
  personaCopy,
  personaReason,
} from "@/features/recap/lib/recapCopy"
import { introActivity, otherActivities } from "@/features/recap/lib/recapScene"

const ICONS: Record<RecapPersona, LucideIcon> = {
  organizer: Megaphone,
  couch: Armchair,
  starter: Rocket,
  partner: Handshake,
  explorer: Compass,
  team: UsersRound,
  early: Sunrise,
  night: Moon,
  weekend: PartyPopper,
  regular: CalendarHeart,
}

/** Who I was this month: the thing worth sharing. A month at home is a joke with a way out. */
export function PersonaCard({ recap, onShare }: { recap: Recap; onShare: () => void }) {
  const { name, line } = personaCopy(recap)
  const Icon = ICONS[recap.persona]
  const isCouch = recap.persona === "couch"
  const reason = personaReason(recap)
  const activities = otherActivities(
    recap.activities.map(({ activity }) => activity),
    introActivity(recap),
  )
  return (
    <RecapCard
      visual={
        <RecapCluster
          dots={activities.map((activity) => (
            <RecapPhoto
              key={activity.id}
              activity={activity}
              sizes="(min-width: 48rem) 300px, 75vw"
            />
          ))}
          ring={
            <Icon
              aria-hidden
              className="size-1/2"
              strokeWidth={1.5}
            />
          }
          ringClassName="bg-hero text-on-hero"
        />
      }
      kicker={`Tvůj styl ${inPeriod(recap.period)}`}
      title={isCouch ? "Gauč vyhrál 1 : 0" : name}
      line={
        isCouch ? (
          missedSentence(recap.missed.count)
        ) : (
          <>
            {line} {reason ? <strong className="font-semibold">{reason}</strong> : null}
          </>
        )
      }
      actions={
        <Button
          size="lg"
          className="h-12 text-base"
          onClick={onShare}
        >
          <Share2 aria-hidden />
          Sdílet
        </Button>
      }
    />
  )
}
