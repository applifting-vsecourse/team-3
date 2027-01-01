import { Button } from "@/components/ui/button"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapMembers } from "@/features/recap/components/RecapMembers"
import { RecapNearby } from "@/features/recap/components/RecapNearby"
import { RecapTopListing } from "@/features/recap/components/RecapTopListing"
import { promotionLine, toppingLine, type RecapPlusLimits } from "@/features/recap/lib/recapCopy"

type Props = {
  benefit: "topping" | "promotion" | "membersOnly"
  recap: Recap
  limits?: RecapPlusLimits
  onNext: () => void
  onSkip: () => void
}

function benefitContent(benefit: Props["benefit"], recap: Recap, limits?: RecapPlusLimits) {
  switch (benefit) {
    case "topping":
      return {
        visual: <RecapTopListing recap={recap} />,
        kicker: "Co navíc s Plus · 1 ze 4",
        title: "Tvoje akce výš v seznamu",
        line: toppingLine(recap, limits),
      }
    case "promotion":
      return {
        visual: <RecapNearby recap={recap} />,
        kicker: "Co navíc s Plus · 2 ze 4",
        title: "Dej vědět lidem v okolí",
        line: promotionLine(limits),
      }
    case "membersOnly":
      return {
        visual: <RecapMembers recap={recap} />,
        kicker: "Co navíc s Plus · 3 ze 4",
        title: "Příště jen s vaší partou?",
        line: "S Plus můžeš ve své skupině uspořádat akci jen pro členy. V hledání ani na mapě se neukáže.",
      }
  }
}

export function PlusBenefitCard({ benefit, recap, limits, onNext, onSkip }: Props) {
  return (
    <RecapCard
      isCompactOnShortScreens
      {...benefitContent(benefit, recap, limits)}
      actions={
        <>
          <Button
            size="lg"
            className="h-12 text-base"
            onClick={onNext}
          >
            Další výhoda
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="min-h-11"
            onClick={onSkip}
          >
            Přeskočit
          </Button>
        </>
      }
    />
  )
}
