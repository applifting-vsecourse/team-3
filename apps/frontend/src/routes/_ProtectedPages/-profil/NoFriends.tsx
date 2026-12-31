import { type ReactNode } from "react"

import { EmptyState } from "@/components/EmptyState/EmptyState"

const INVITE_WARNING =
  "Kdo se přes odkaz zaregistruje, pošle ti žádost o přátelství. Přijmi jen ty, které znáš – přátelé vidí, na které akce jdeš."

/**
 * No friends yet (#474, NN/g: an empty state says what will be here and leads to the task): a
 * block on the page, not a card, with the ways to find some. The warning from the profile's
 * invite goes along, as the link lets whoever opens it see where one goes.
 */
export function NoFriends({ actions }: { actions?: ReactNode }) {
  return (
    <EmptyState
      title="Zatím tu nikoho nemáš"
      action={
        actions ? (
          <>
            <div className="flex flex-wrap justify-center gap-3">{actions}</div>
            <p className="max-w-120 text-caption text-muted-foreground">{INVITE_WARNING}</p>
          </>
        ) : null
      }
    >
      Najdi parťáky z okolí, nebo pozvi kamaráda.
    </EmptyState>
  )
}
