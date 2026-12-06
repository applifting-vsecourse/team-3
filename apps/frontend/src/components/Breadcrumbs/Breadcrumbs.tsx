import { Fragment, useState } from "react"
import { Link, useCanGoBack, useLocation, useRouter, type LinkProps } from "@tanstack/react-router"

import { previousEntry } from "@/components/BackLink/backTarget"
import { cn } from "@/lib/utils"

export type Crumb = Pick<LinkProps, "to" | "params" | "search"> & { label: string }

/** A part longer than this ends in „…“; the whole name stays its accessible name (N27). */
export const CRUMB_MAX_LENGTH = 28

/**
 * Where the page sits (N27, Figma Drobečky, #596 › Navigace): the pages above it, each a link,
 * „›“ between them — never the page itself, its title is right under them. A longer path folds
 * its middle into „…“, a button that opens the rest: on a phone from three parts, from `md`
 * from four, so it stays one line. The first part comes back to the list as it was left —
 * filters included — when the user came from there (as `BackLink`, QA-02).
 * On the dark band: `on-hero` text, underlined, every part a 40 px target.
 */
export function Breadcrumbs({ crumbs, className }: { crumbs: Crumb[]; className?: string }) {
  const [isOpen, setIsOpen] = useState(false)
  const isFoldable = crumbs.length > 2 && !isOpen

  return (
    <nav
      aria-label="Drobečková navigace"
      className={className}
    >
      <ol className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-sm text-on-hero">
        {crumbs.map((crumb, index) => {
          const isMiddle = index > 0 && index < crumbs.length - 1
          // the middle folds on a phone from three parts, from `md` from four (N27)
          const isFolded = isFoldable && isMiddle
          const foldClass = isFolded ? (crumbs.length > 3 ? "hidden" : "max-md:hidden") : null
          return (
            <Fragment key={`${index}-${crumb.label}`}>
              {isFolded && index === 1 ? (
                <li
                  className={cn(
                    "flex items-center gap-x-1.5",
                    crumbs.length > 3 ? null : "md:hidden",
                  )}
                >
                  <Separator />
                  <button
                    type="button"
                    aria-label="Zobrazit celou cestu"
                    onClick={() => setIsOpen(true)}
                    className="inline-flex min-h-10 items-center rounded-sm underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
                  >
                    …
                  </button>
                </li>
              ) : null}
              <li className={cn("flex min-w-0 items-center gap-x-1.5", foldClass)}>
                {index > 0 ? <Separator /> : null}
                <CrumbLink
                  crumb={crumb}
                  isFirst={index === 0}
                />
              </li>
            </Fragment>
          )
        })}
      </ol>
    </nav>
  )
}

function Separator() {
  return (
    <span
      aria-hidden
      className="text-on-hero-muted"
    >
      ›
    </span>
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
  const className =
    "inline-flex min-h-10 min-w-0 items-center rounded-sm underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
  const text = short ? (
    <>
      <span aria-hidden>{short}</span>
      <span className="sr-only">{crumb.label}</span>
    </>
  ) : (
    crumb.label
  )
  // the list the user came from, with its filters: a plain click goes back in the history,
  // so it comes back with its scroll position too
  const previous = isFirst && canGoBack ? previousEntry(index) : undefined
  const target = router.buildLocation({ to: crumb.to, params: crumb.params })
  if (previous?.pathname === target.pathname) {
    return (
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
    )
  }
  return (
    <Link
      to={crumb.to}
      params={crumb.params}
      search={crumb.search}
      title={short ? crumb.label : undefined}
      className={className}
    >
      {text}
    </Link>
  )
}
