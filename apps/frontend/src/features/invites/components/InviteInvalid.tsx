import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { BandButton } from "@/components/PageBand/BandButton"
import { PageBand } from "@/components/PageBand/PageBand"
import { PAGE } from "@/lib/pageLayout"

/**
 * An invite link that leads to no one (#554): malformed, replaced by „Vytvořit nový odkaz“, or
 * its owner's account is blocked or deleted — one and the same page, as the API answers them
 * alike. Built like the 404 page (the band, one line, the ways on, the upcoming events under
 * it), so it isn't a dead end: a visitor can still sign up, anyone can browse the events.
 */
export function InviteInvalid({
  isVisitor,
  more,
  description = "Odkaz je neplatný, nebo ho mezitím nahradil nový. Popros o aktuální odkaz toho, od koho ho máš.",
  browse = { to: ROUTES.events, label: "Procházet akce" },
  groupId,
}: {
  /** Undefined while the session loads: no sign-up offered to someone signed in. */
  isVisitor?: boolean
  /** The upcoming events under the band, from the events feature (the route puts it in). */
  more?: ReactNode
  /** Why it doesn't work; the group's invite (#352) can also have expired. */
  description?: string
  /** Where to go on: the events, or the groups for a group's invite (#352). */
  browse?: { to: typeof ROUTES.events | typeof ROUTES.groups; label: string }
  /** A group's used-up invite (#742): its page, where one may ask to join, instead of `browse`. */
  groupId?: string | null
}) {
  return (
    <main className="flex-1">
      <PageBand
        title="Pozvánka už neplatí"
        description={description}
      >
        <div className="flex flex-wrap gap-3 pt-1">
          {isVisitor ? (
            <BandButton asChild>
              <Link to={ROUTES.signup}>Zaregistrovat se</Link>
            </BandButton>
          ) : null}
          <BandButton
            asChild
            variant={isVisitor ? "outline" : "default"}
          >
            {groupId ? (
              <Link
                to={ROUTES.groupDetail}
                params={{ groupId }}
              >
                Na stránku skupiny
              </Link>
            ) : (
              <Link to={browse.to}>{browse.label}</Link>
            )}
          </BandButton>
        </div>
      </PageBand>
      {more ? <div className={PAGE}>{more}</div> : null}
    </main>
  )
}
