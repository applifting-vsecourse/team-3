/**
 * On a wide screen the deck is one card on its side: the photo in the first column, the reasons
 * in the second and the buttons under them. The buttons aren't part of the card (they stay, with
 * the focus, while the cards fly off), so the cards share the deck's own columns and rows: the
 * reasons always end where the buttons start, however tall those are.
 */
export const DECK_GRID =
  "lg:grid lg:max-w-none lg:min-h-120 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[1fr_auto] lg:gap-0"

/**
 * The photo of the upright card: 300 px, as in the design. Between `md` and `lg` a low window
 * (a tablet on its side, a small browser window) takes it lower, so the name over its bottom edge
 * stays above the bar with the buttons: 29 rem are the page above the card and that bar.
 */
export const DECK_PHOTO = "h-75 md:max-lg:h-[clamp(10rem,100dvh-29rem,18.75rem)] lg:h-auto"

/** Everything from the deck down to the card: over all of the deck's columns and rows. */
export const DECK_LAYER =
  "lg:grid lg:[grid-area:1/1/-1/-1] lg:grid-cols-subgrid lg:grid-rows-subgrid"
