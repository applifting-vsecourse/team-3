import type { Recap } from "@/features/recap/api/recapSchemas"

import { unfilledSentence } from "./recapCopy"

export type RecapCardId =
  | "welcome"
  | "intro"
  | "persona"
  | "numbers"
  | "year"
  | "activity"
  | "crew"
  | "place"
  | "missed"
  | "organizing"
  | "next"
  | "share"
  | "plus"

export type RecapPlusOffer = {
  context: "topping" | "recap"
  title: string
  line: string
}

/**
 * Plus is offered only from what this very recap showed: events that didn't fill, or a month
 * worth comparing. Whoever has Plus, or stayed at home, gets no offer.
 */
export function recapPlusOffer(recap: Recap): RecapPlusOffer | null {
  if (recap.plan === "plus") return null
  const unfilled = recap.organizing?.unfilled ?? 0
  if (unfilled > 0) {
    return {
      context: "topping",
      title: unfilledSentence(unfilled),
      line: "S topováním bude tvoje další akce první, když někdo hledá v její lokalitě.",
    }
  }
  if (recap.numbers.events === 0) return null
  return {
    context: "recap",
    title: "Jak si stojíš proti minulému měsíci?",
    line: "S Plus to uvidíš každý měsíc a na konci roku dostaneš Rok v kostce.",
  }
}

export const metCount = ({ crew }: Pick<Recap, "crew">): number => crew.friends.length + crew.others

/** Which cards this recap has, in order: a card with nothing to say isn't there. */
export function recapCards(
  recap: Recap,
  { isPlusSold }: { isPlusSold: boolean },
): readonly RecapCardId[] {
  if (recap.isNewcomer) return ["welcome", "next"]
  const wasThere = recap.numbers.events > 0
  const cards: (RecapCardId | false)[] = [
    "intro",
    "persona",
    wasThere && "numbers",
    wasThere && recap.byMonth !== null && "year",
    recap.topActivity !== null && "activity",
    metCount(recap) > 0 && "crew",
    recap.topPlace !== null && "place",
    recap.missed.events.length > 0 && "missed",
    recap.organizing !== null && "organizing",
    "next",
    "share",
    isPlusSold && recapPlusOffer(recap) !== null && "plus",
  ]
  return cards.filter((card): card is RecapCardId => card !== false)
}
