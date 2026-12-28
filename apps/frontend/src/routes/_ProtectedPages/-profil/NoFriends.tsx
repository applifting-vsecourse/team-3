import { type ReactNode } from "react"

/** The page's empty friends (#474): the way on is under it, Najdi parťáka and the invite. */
export const NO_FRIENDS_YET = "Zatím tu nikoho nemáš. Najdi parťáky z okolí, nebo pozvi kamaráda."

export const INVITE_WARNING =
  "Kdo se přes odkaz zaregistruje, pošle ti žádost o přátelství. Přijmi jen ty, které znáš – přátelé vidí, na které akce jdeš."

/**
 * No friends yet (#474, NN/g: an empty state says what will be here and leads to the task): a
 * block on the page, not a card, with the ways to find some. The warning from the profile's
 * invite goes along, as the link lets whoever opens it see where one goes.
 */
export function NoFriends({ actions }: { actions?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-body">{NO_FRIENDS_YET}</p>
      {actions ? (
        <>
          <div className="flex flex-wrap gap-3">{actions}</div>
          <p className="text-caption text-muted-foreground">{INVITE_WARNING}</p>
        </>
      ) : null}
    </div>
  )
}
