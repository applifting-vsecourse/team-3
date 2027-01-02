import { Fragment, useState } from "react"
import { Link, useCanGoBack, useLocation, useRouter, type LinkProps } from "@tanstack/react-router"

import { previousEntry } from "@/components/BackLink/backTarget"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { cn } from "@/lib/utils"

export type Crumb = Pick<LinkProps, "to" | "params" | "search"> & { label: string }

/** A part longer than this ends in „…“; the whole name stays its accessible name (N27). */
export const CRUMB_MAX_LENGTH = 28

/**
 * Where the page sits (N27, Figma Drobečky, #596 › Navigace): the pages above it, each a link,
 * „›“ between them — never the page itself, its title is right under them. A longer path folds
 * its middle into „…“, a button that opens the rest: on a phone from three parts, from `md`
 * from four, so it stays one line. The part the user came from goes back in the history (as
 * `BackLink`, QA-02), so the list comes back as it was left, filters included.
 * On the dark band: `on-hero` text, underlined, every part a 40 px target. Built from the kit's
 * breadcrumb (AGENTS.md › UI controls come from the kit, review #599).
 */
export function Breadcrumbs({ crumbs, className }: { crumbs: Crumb[]; className?: string }) {
  const [isOpen, setIsOpen] = useState(false)
  const isFoldable = crumbs.length > 2 && !isOpen

  return (
    <Breadcrumb
      aria-label="Drobečková navigace"
      className={className}
    >
      <BreadcrumbList className="min-w-0 gap-x-1.5 gap-y-0 text-on-hero sm:gap-x-1.5">
        {crumbs.map((crumb, index) => {
          const isMiddle = index > 0 && index < crumbs.length - 1
          // the middle folds on a phone from three parts, from `md` from four (N27)
          const isFolded = isFoldable && isMiddle
          const foldClass = isFolded ? (crumbs.length > 3 ? "hidden" : "max-md:hidden") : null
          return (
            <Fragment key={`${index}-${crumb.label}`}>
              {isFolded && index === 1 ? (
                <>
                  <Separator className={crumbs.length > 3 ? null : "md:hidden"} />
                  <BreadcrumbItem className={crumbs.length > 3 ? undefined : "md:hidden"}>
                    <button
                      type="button"
                      aria-label="Zobrazit celou cestu"
                      onClick={() => setIsOpen(true)}
                      className={CRUMB_TARGET}
                    >
                      …
                    </button>
                  </BreadcrumbItem>
                </>
              ) : null}
              {index > 0 ? <Separator className={foldClass} /> : null}
              <BreadcrumbItem className={cn("min-w-0", foldClass)}>
                <CrumbLink
                  crumb={crumb}
                  isFirst={index === 0}
                />
              </BreadcrumbItem>
            </Fragment>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}

/** Every part a 40 px target, underlined on the dark band (N27). */
const CRUMB_TARGET =
  "inline-flex min-h-10 min-w-0 items-center rounded-sm underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"

/** „›“ as in Figma Drobečky, only for the eye (the kit's separator is hidden from a screen reader). */
function Separator({ className }: { className?: string | null }) {
  return (
    <BreadcrumbSeparator className={cn("text-on-hero-muted", className)}>›</BreadcrumbSeparator>
  )
}

/** The label cut to `CRUMB_MAX_LENGTH`, with „…“; undefined when it fits. */
export function shortCrumbLabel(label: string): string | undefined {
  return label.length > CRUMB_MAX_LENGTH
    ? `${label.slice(0, CRUMB_MAX_LENGTH - 1).trimEnd()}…`
    : undefined
}

function CrumbLink({ crumb, isFirst }: { crumb: Crumb; isFirst: boolean }) {
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const index = useLocation({ select: (location) => location.state.__TSR_index })
  const short = shortCrumbLabel(crumb.label)
  // the kit's hover colour is for a light page: the band keeps its own
  const className = cn(CRUMB_TARGET, "hover:text-on-hero")
  const text = short ? (
    <>
      <span aria-hidden>{short}</span>
      <span className="sr-only">{crumb.label}</span>
    </>
  ) : (
    crumb.label
  )
  // the page the user came from: a plain click goes back in the history, so a list comes back
  // with its filters and scroll position, and the page's own way back still leads to its list
  const previous = canGoBack ? previousEntry(index) : undefined
  const target = router.buildLocation({
    to: crumb.to,
    params: crumb.params,
    search: crumb.search,
  })
  // two parts can share a path (Moje › Proběhlé): after the first one the search decides too
  const isPrevious =
    isFirst || !crumb.search
      ? previous?.pathname === target.pathname
      : previous?.href === target.href
  if (previous && isPrevious) {
    return (
      <BreadcrumbLink asChild>
        <a
          href={previous.href}
          title={short ? crumb.label : undefined}
          className={className}
          onClick={(e) => {
            if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
            e.preventDefault()
            router.history.back()
          }}
        >
          {text}
        </a>
      </BreadcrumbLink>
    )
  }
  return (
    <BreadcrumbLink asChild>
      <Link
        to={crumb.to}
        params={crumb.params}
        search={crumb.search}
        title={short ? crumb.label : undefined}
        className={className}
      >
        {text}
      </Link>
    </BreadcrumbLink>
  )
}
