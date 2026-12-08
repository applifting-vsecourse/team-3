import { useId } from "react"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { PersonAvatar } from "@/components/PersonAvatar/PersonAvatar"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

import type { Inviter } from "@/features/invites/api/invitesSchemas"
import { invitePath } from "@/features/invites/lib/invite"

/**
 * „Kam jde“ for a visitor who came through an invite (#554, PO 29. 11.): blurred event cards
 * with „Chceš vidět, na jaké akce {jméno} chodí? Zaregistruj se.“ over them — the profile's
 * header stays readable, only what a friend sees is locked (Strava, Instagram, LinkedIn: the
 * header in the open, the content behind sign-up; Instagram: „Sign up“ first, „Log in“ beside
 * it). Research in #554.
 *
 * Privacy: the cards are drawn, not data. The API sends a visitor only how many there are (at
 * most 3), so nothing under the blur can be read from the page or its source. They are
 * `aria-hidden` and `inert`: a screen reader and Tab skip them and get the real text and the two
 * links. With none, no cards: an honest line instead of a pretend list.
 *
 * Both links carry the invite in `from`, so the sign-up shows „{jméno} tě zve“ and the
 * onboarding ends with the friend request; signing in leads back through the link to this
 * profile with the ordinary „Přidat do přátel“.
 */
export function InviteProfileWall({ code, inviter }: { code: string; inviter?: Inviter }) {
  const headingId = useId()
  const from = invitePath(code)
  if (!inviter) {
    return (
      <Skeleton
        role="status"
        aria-label="Načítám pozvánku"
        className="h-48 w-full rounded-2xl"
      />
    )
  }
  const count = Math.min(inviter.upcomingEventsCount, 3)
  return (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col gap-4"
    >
      <h2
        id={headingId}
        className="type-feature"
      >
        Kam <span className="highlight-keyword">jde</span>
      </h2>
      {/* one grid cell for both: the cell grows to the taller of the cards and the wall */}
      <div className="grid grid-cols-1">
        {count > 0 ? (
          <ul
            aria-hidden="true"
            inert
            data-testid="invite-wall-placeholders"
            className="pointer-events-none col-start-1 row-start-1 grid grid-cols-1 gap-3 blur-sm select-none"
          >
            {Array.from({ length: count }, (_, index) => (
              <PlaceholderCard key={index} />
            ))}
          </ul>
        ) : null}
        {/* above the cards: `blur` makes them a stacking context, painted over plain blocks
            that come after them – the wall would sit under the blur (seen on the stack) */}
        <div
          data-testid="invite-wall"
          className="relative z-10 col-start-1 row-start-1 flex items-center justify-center"
        >
          <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl border border-card-border bg-card/80 p-5 text-center">
            <PersonAvatar
              name={inviter.nickname}
              className="size-12"
            />
            <p className="type-card-heading break-words">
              Chceš vidět, na jaké akce {inviter.nickname} chodí?
            </p>
            <p className="text-body text-muted-foreground">
              {count === 0 ? "Zrovna žádnou nadcházející veřejnou akci nemá. " : null}
              Zaregistruj se a pošli žádost o přátelství. Až ji přijme, uvidíte navzájem, kam
              chodíte.
            </p>
            <div className="flex w-full flex-col gap-2 pt-1">
              <Button
                asChild
                size="lg"
                className="h-11 w-full"
              >
                <Link
                  to={ROUTES.signup}
                  search={{ from }}
                >
                  Zaregistrovat se
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-11 w-full"
              >
                <Link
                  to={ROUTES.login}
                  search={{ from }}
                >
                  Přihlásit se
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/** A row event card's outline (Foto řádek): the date tile and three lines, no text at all. */
function PlaceholderCard() {
  return (
    <li className="flex gap-3 rounded-2xl border border-card-border bg-card p-3">
      <div className="size-16 shrink-0 rounded-xl border border-tile-border bg-secondary" />
      <div className="flex min-w-0 flex-1 flex-col gap-2 py-1">
        <div className="h-4 w-3/4 rounded-md bg-accent" />
        <div className="h-3 w-1/2 rounded-md bg-accent" />
        <div className="h-3 w-1/3 rounded-md bg-accent" />
      </div>
    </li>
  )
}
