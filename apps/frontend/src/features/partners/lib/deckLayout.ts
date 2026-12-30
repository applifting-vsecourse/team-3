/**
 * On a wide screen the deck is one card on its side: the photo in the first column, the reasons
 * in the second and the buttons under them. The buttons aren't part of the card (they stay, with
 * the focus, while the cards fly off), so the cards share the deck's own columns and rows: the
 * reasons always end where the buttons start, however tall those are.
 */
export const DECK_GRID =
  "lg:grid lg:max-w-none lg:min-h-120 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[1fr_auto] lg:gap-0"

/** Everything from the deck down to the card: over all of the deck's columns and rows. */
export const DECK_LAYER =
  "lg:grid lg:[grid-area:1/1/-1/-1] lg:grid-cols-subgrid lg:grid-rows-subgrid"
