import type { MouseEvent } from "react"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * „Přeskočit na obsah“ (QA-A069, WCAG 2.2 SC 2.4.1 Bypass Blocks): the first Tab stop
 * of every page, hidden until focused, as GOV.UK, GitHub and Airbnb have it. Each page has its
 * own `<main>`, so the link finds it when used and moves the focus there — past the header and
 * its menu.
 */
export function SkipLink() {
  const skip = (event: MouseEvent<HTMLAnchorElement>) => {
    const main = document.querySelector<HTMLElement>("main")
    if (!main) return
    event.preventDefault()
    // focusable by script only, so it is no extra Tab stop; no ring around the whole page
    if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1")
    main.classList.add("outline-none")
    main.focus()
    main.scrollIntoView?.({ block: "start" })
  }
  return (
    <a
      href="#obsah"
      onClick={skip}
      className={cn(
        buttonVariants({ variant: "outline", size: "lg" }),
        "sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-2 focus-visible:left-2 focus-visible:z-50",
      )}
    >
      Přeskočit na obsah
    </a>
  )
}
