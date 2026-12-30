import type { ReactNode } from "react"

import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCircles } from "@/features/recap/components/RecapCircles"
import { RecapStat } from "@/features/recap/components/RecapStat"
import type { RecapPlusOffer } from "@/features/recap/lib/recapCards"

/** Plus from what the month showed; the button opens the dialog (from the premium feature). */
export function PlusCard({ offer, action }: { offer: RecapPlusOffer; action: ReactNode }) {
  return (
    <RecapCard
      visual={
        <RecapCircles
          dots={[]}
          ring={
            <RecapStat
              value="+"
              unit="Plus"
            />
          }
        />
      }
      title={offer.title}
      line={offer.line}
      actions={action}
    />
  )
}
