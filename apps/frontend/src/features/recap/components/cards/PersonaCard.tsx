import {
  Armchair,
  CalendarHeart,
  Compass,
  Handshake,
  Megaphone,
  Moon,
  Rocket,
  Sunrise,
  Swords,
  UsersRound,
  type LucideIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"

import type { Recap, RecapPersona } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCircles } from "@/features/recap/components/RecapCircles"
import { missedSentence, periodName, personaCopy } from "@/features/recap/lib/recapCopy"

const ICONS: Record<RecapPersona, LucideIcon> = {
  organizer: Megaphone,
  couch: Armchair,
  starter: Rocket,
  partner: Handshake,
  explorer: Compass,
  team: UsersRound,
  early: Sunrise,
  night: Moon,
  weekend: Swords,
  regular: CalendarHeart,
}

/** Who I was this month: the thing worth sharing. A month at home is a joke with a way out. */
export function PersonaCard({ recap, onShare }: { recap: Recap; onShare: () => void }) {
  const { name, line } = personaCopy(recap)
  const Icon = ICONS[recap.persona]
  const isCouch = recap.persona === "couch"
  return (
    <RecapCard
      visual={
        <RecapCircles
          dots={[]}
          ring={
            <Icon
              aria-hidden
              className="size-16"
              strokeWidth={1.5}
            />
          }
        />
      }
      title={isCouch ? `${periodName(recap.period)}? Gauč vyhrál 1 : 0.` : name}
      line={isCouch ? missedSentence(recap.missed.count) : line}
      actions={
        <Button
          size="lg"
          className="h-11"
          onClick={onShare}
        >
          Sdílet
        </Button>
      }
    />
  )
}
