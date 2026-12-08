import { Link, useCanGoBack, useLocation, useRouter, type LinkProps } from "@tanstack/react-router"
import { ArrowLeft } from "lucide-react"

import { backLabel, previousEntry } from "@/components/BackLink/backTarget"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type BackLinkProps = Pick<LinkProps, "to" | "params" | "search"> & {
  /** In place of `to`: a page of the app with its search, e.g. the sign-in's `from` (#370). */
  href?: string
  /** The label when there is no history, e.g. „Všechny akce“ for `to` = the list. */
  fallbackLabel: string
  /**
   * The label for `to` where Figma names it (e.g. „Skupiny“), used when the link leads there
   * — with no history to go back in.
   */
  label?: string
  /** Only the arrow on a phone (Figma Header/Sub); the label stays the link's name. */
  isIconOnlyOnMobile?: boolean
}

/**
 * Back to where the user came from — a list keeps its filters in the URL, so they come back
 * too — and named after that page („Moje akce“, „Akce“…; N9, #187), or „Zpět“ where it has no
 * name. The href is that page as well, so the name, the href and the click agree (QA-02). A
 * shared link, or a page reloaded so the previous one isn't known, leads to `to` instead,
 * named by `label`/`fallbackLabel`.
 */
export function BackLink({
  to,
  params,
  search,
  href,
  fallbackLabel,
  label,
  isIconOnlyOnMobile = false,
}: BackLinkProps) {
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const index = useLocation({ select: (location) => location.state.__TSR_index })
  const previous = canGoBack ? previousEntry(index) : undefined

  return (
    <Button
      asChild
      variant="ghost"
      size="sm"
      // 40 px on a phone (DESIGN › Accessibility), the kit's 32 px from desktop
      className={cn("-ml-3 w-fit max-md:h-10", isIconOnlyOnMobile && "size-10 md:h-8 md:w-fit")}
    >
      {previous ? (
        // a plain anchor: the href is a whole path with its search, a click goes back
        <a
          href={previous.href}
          onClick={(e) => {
            // a new tab or window opens the href; a plain click goes back in the history itself,
            // so the list comes back with its scroll position too
            if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
            e.preventDefault()
            router.history.back()
          }}
        >
          <ArrowLeft />
          <span className={cn(isIconOnlyOnMobile && "sr-only md:not-sr-only")}>
            {backLabel(previous.pathname) ?? "Zpět"}
          </span>
        </a>
      ) : (
        <Link
          to={to}
          params={params}
          search={search}
          href={href}
        >
          <ArrowLeft />
          <span className={cn(isIconOnlyOnMobile && "sr-only md:not-sr-only")}>
            {label ?? fallbackLabel}
          </span>
        </Link>
      )}
    </Button>
  )
}
