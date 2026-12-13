import { createContext, useContext } from "react"

/**
 * True under a layout that already has the page's `<main>` (the signed-in pages): a page shown
 * in its place, like the error page, then doesn't nest a second one (QA-A189).
 */
export const InsideMainContext = createContext(false)

export const useIsInsideMain = () => useContext(InsideMainContext)
