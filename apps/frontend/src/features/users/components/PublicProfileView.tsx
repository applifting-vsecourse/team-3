import { useState, type ReactNode } from "react"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { ActivityTag } from "@/components/ActivityTag/ActivityTag"
import { PageBand } from "@/components/PageBand/PageBand"
import { PersonRow } from "@/components/PersonRow/PersonRow"
import { StarsShown } from "@/components/RatingStars/StarsShown"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { commonGroundLine } from "@/lib/commonGround"
import { imageUrl } from "@/lib/image"
import { initials } from "@/lib/initials"
import { PAGE } from "@/lib/pageLayout"
import { formatAverage, ratingRolesLabel } from "@/lib/ratingSummary"
import { cn } from "@/lib/utils"

import {
  type PublicOrganizedEvent,
  type PublicProfile,
  type PublicSummary,
  type PublicUpcomingEvent,
} from "@/features/users/api/publicProfile"

const date = (value: Date) =>
  value.toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric" })

// a shared link has no history: back to the events, as before
const BACK = { to: ROUTES.events, fallbackLabel: "Všechny akce" } as const

/**
 * /uzivatele/:userId (#179): who someone is in the band — name, ratings, interests — and
 * below in two columns on desktop (DESIGN.md › Layout) the ratings as a participant, and as
 * an organizer with the past events they organised. Friends (#307, Figma B-07f, B-07g): the
 * friendship's block tops the first column, „Kam jde“ the second — on a phone that is the
 * block under the band and Kam jde before the organised events, as in Figma.
 */
export function PublicProfileView({
  profile,
  isLoading,
  isNotFound,
  error,
  onRetry,
  renderOrganizedEvent,
  friendshipAction,
  renderUpcomingEvent,
  inviteWall,
  report,
  renderRatingReport,
}: {
  profile?: PublicProfile
  isLoading?: boolean
  isNotFound?: boolean
  error?: Error
  onRetry: () => void
  /** A past event as its card — organised, or visited (#64) — from the events feature (the route puts it in). */
  renderOrganizedEvent: (event: PublicOrganizedEvent) => ReactNode
  /** The friendship's block by the viewer's relation (Figma B-07 · Stavy), from the friends feature. */
  friendshipAction?: ReactNode
  /** An event of Kam jde as its card, from the events feature. */
  renderUpcomingEvent: (event: PublicUpcomingEvent) => ReactNode
  /**
   * A visitor who came through this person's invite (#554): the blurred „Kam jde“ with the way
   * to sign up, from the invites feature. It takes the friendship block's place at the top (on
   * a phone right under the band), and Kam jde below then isn't repeated.
   */
  inviteWall?: ReactNode
  /** „Nahlásit uživatele“ (#542): quiet, under both columns; the route decides who gets it. */
  report?: ReactNode
  /** „Nahlásit“ under a rating's comment (#67), from the reports feature; the route decides. */
  renderRatingReport?: (rating: PublicProfile["participantRatings"][number]) => ReactNode
}) {
  if (isNotFound) {
    return (
      <State title="Profil nenalezen">
        <p className="text-muted-foreground">
          Profil není dostupný. Zkus se vrátit na přehled akcí.
        </p>
      </State>
    )
  }
  if (isLoading) {
    return (
      <State title="Profil uživatele">
        <p
          role="status"
          aria-busy="true"
          className="text-muted-foreground"
        >
          Načítání profilu…
        </p>
      </State>
    )
  }
  // A failed refresh must not keep moderated ratings or a removed account on screen.
  if (error || !profile) {
    return (
      <State title="Profil uživatele">
        <p
          role="alert"
          className="text-destructive"
        >
          Profil se nepodařilo načíst. Zkontroluj připojení a zkus to znovu.
        </p>
        <Button
          variant="outline"
          onClick={onRetry}
        >
          Zkusit znovu
        </Button>
      </State>
    )
  }

  const commonGround = commonGroundLine(profile.mutualFriendsCount, profile.sharedEventsCount)

  return (
    <>
      <PageBand
        title={<span className="break-words">{profile.nickname}</span>}
        back={BACK}
        // the photo when the person shows it to this viewer (#64), else the initials as on /profil
        leading={
          <BandAvatar
            name={profile.nickname}
            photoKey={profile.photoKey}
          />
        }
        description={ratingRolesLabel({
          participant: profile.participantSummary,
          organizer: profile.organizerSummary,
        })}
      >
        {/* #346: the full name only when the API sends it, i.e. the viewer is close to the person */}
        {profile.fullName ? <p className="text-on-hero-muted">{profile.fullName}</p> : null}
        {/* #608: what the viewer has in common with them, one line, nothing when nothing */}
        {commonGround ? <p className="text-on-hero-muted">{commonGround}</p> : null}
        <section
          aria-label="Zájmy"
          className="flex flex-wrap gap-2"
        >
          {profile.interests.length ? (
            profile.interests.map((interest) => (
              <ActivityTag
                key={interest.id}
                name={interest.name}
                className="border border-tile-border"
              />
            ))
          ) : (
            <p className="text-sm text-on-hero-muted">Zájmy zatím nejsou vyplněné.</p>
          )}
        </section>
      </PageBand>
      {/* two columns on desktop, so no half of the screen stays empty (DESIGN.md › Layout) */}
      <div className={cn(PAGE, "grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-16")}>
        <div className="flex min-w-0 flex-col gap-12">
          {inviteWall ??
            (friendshipAction ? <div className="lg:max-w-105">{friendshipAction}</div> : null)}
          {profile.bio ? (
            <section
              className="flex min-w-0 flex-col gap-2"
              aria-labelledby="about"
            >
              <h2
                id="about"
                className="type-feature"
              >
                O <span className="highlight-keyword">mně</span>
              </h2>
              {/* written by the person: as they wrote it (DESIGN.md › Copy) */}
              <p className="max-w-2xl break-words whitespace-pre-line">{profile.bio}</p>
            </section>
          ) : null}
          <section
            className="flex min-w-0 flex-col gap-4"
            // nothing to show yet: the band says „zatím bez hodnocení“ once (#528)
            hidden={profile.participantSummary.count === 0}
            aria-labelledby="participant-ratings"
          >
            <h2
              id="participant-ratings"
              className="type-feature"
            >
              Jako <span className="highlight-keyword">účastník</span>
            </h2>
            <Summary value={profile.participantSummary} />
            {profile.participantRatings.length ? (
              <ul className="flex flex-col divide-y divide-border">
                {profile.participantRatings.map((rating) => (
                  <li
                    key={rating.id}
                    className="flex flex-col gap-2 py-4 first:pt-0"
                  >
                    {rating.author ? (
                      <PersonRow
                        name={rating.author.nickname}
                        fullName={rating.author.fullName}
                        userId={rating.author.id}
                      />
                    ) : (
                      <p className="text-sm text-muted-foreground">Organizátor</p>
                    )}
                    <p className="flex items-center gap-2 text-sm">
                      <StarsShown stars={rating.stars} />
                      <span className="text-muted-foreground">{date(rating.createdAt)}</span>
                    </p>
                    {rating.comment ? (
                      <p className="break-words whitespace-pre-line">{rating.comment}</p>
                    ) : null}
                    <Link
                      className="w-fit text-sm underline underline-offset-4"
                      to={ROUTES.eventDetail}
                      params={{ eventId: rating.event.id }}
                    >
                      {rating.event.title}
                    </Link>
                    {renderRatingReport?.(rating)}
                  </li>
                ))}
              </ul>
            ) : null}
            {profile.participantSummary.count > profile.participantRatings.length ? (
              <p className="text-sm text-muted-foreground">
                Další hodnocení jsou z neveřejných akcí, počítají se jen do průměru.
              </p>
            ) : null}
          </section>
          {profile.pastEvents ? (
            <section
              className="flex flex-col gap-4"
              aria-labelledby="past-events"
            >
              <h2
                id="past-events"
                className="type-feature"
              >
                <span className="highlight-keyword">Navštívené</span> akce
              </h2>
              {profile.pastEvents.length ? (
                <ul className="grid grid-cols-1 gap-3">
                  {profile.pastEvents.map((event) => (
                    <li key={event.id}>{renderOrganizedEvent(event)}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">Zatím žádná proběhlá veřejná akce.</p>
              )}
            </section>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-col gap-12">
          {inviteWall ? null : (
            <UpcomingEvents
              profile={profile}
              renderUpcomingEvent={renderUpcomingEvent}
            />
          )}
          <section
            className="flex flex-col gap-4"
            hidden={profile.organizerSummary.count === 0 && profile.eventSummary.count === 0}
            aria-labelledby="organizer-ratings"
          >
            <h2
              id="organizer-ratings"
              className="type-feature"
            >
              Jako <span className="highlight-keyword">organizátor</span>
            </h2>
            <dl className="flex flex-col gap-4">
              <div>
                <dt className="mb-1 text-sm text-muted-foreground">Hodnocení organizátora</dt>
                <dd>
                  <Summary value={profile.organizerSummary} />
                </dd>
              </div>
              <div>
                <dt className="mb-1 text-sm text-muted-foreground">Hodnocení pořádaných akcí</dt>
                <dd>
                  <Summary value={profile.eventSummary} />
                </dd>
              </div>
            </dl>
            <p className="text-sm text-muted-foreground">
              Hodnocení se vztahuje k osobně pořádaným akcím.
            </p>
          </section>
          {profile.organizedEvents.length ? (
            <section
              className="flex flex-col gap-4"
              aria-labelledby="organized-events"
            >
              <h2
                id="organized-events"
                className="type-feature"
              >
                <span className="highlight-keyword">Pořádané</span> akce
              </h2>
              {/* grid-cols-1 = minmax(0, 1fr): a long title truncates instead of widening the column */}
              <ul className="grid grid-cols-1 gap-3">
                {profile.organizedEvents.map((event) => (
                  <li key={event.id}>{renderOrganizedEvent(event)}</li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
        {report ? <div className="lg:col-span-2">{report}</div> : null}
      </div>
    </>
  )
}

/**
 * „Kam jde“ (#307, Figma B-07f, B-07g): for a friend the nearest few events the API lets the
 * viewer see — never a private one, nor one of someone else's group; for anyone else, a visitor
 * too, one line instead. Not on one's own profile: one's own events are in Moje.
 */
function UpcomingEvents({
  profile,
  renderUpcomingEvent,
}: {
  profile: PublicProfile
  renderUpcomingEvent: (event: PublicUpcomingEvent) => ReactNode
}) {
  if (profile.friendship === "self") return null
  const events = profile.friendship === "friends" ? (profile.upcomingEvents ?? []) : null
  return (
    <section
      className="flex flex-col gap-4"
      aria-labelledby="upcoming-events"
    >
      <h2
        id="upcoming-events"
        className="type-feature"
      >
        Kam <span className="highlight-keyword">jde</span>
      </h2>
      {events === null ? (
        <p className="text-muted-foreground">Kam chodí, vidí jen přátelé.</p>
      ) : events.length === 0 ? (
        <p className="text-muted-foreground">Zatím nemá žádné nadcházející akce.</p>
      ) : (
        <>
          {/* grid-cols-1 = minmax(0, 1fr): a long title truncates instead of widening the column */}
          <ul className="grid grid-cols-1 gap-3">
            {events.map((event) => (
              <li key={event.id}>{renderUpcomingEvent(event)}</li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            Jen nadcházející akce, které jsou přístupné i tobě.
          </p>
        </>
      )}
    </section>
  )
}

/**
 * The photo when the person shows it to this viewer (#64) — its small variant, 480 px is
 * plenty — else, or when it fails to load, the initials as on /profil.
 */
function BandAvatar({ name, photoKey }: { name: string; photoKey: string | null }) {
  const [failed, setFailed] = useState<string>()
  const src = photoKey ? `${imageUrl(photoKey)}/small` : undefined
  return (
    <Avatar
      aria-hidden="true"
      className="size-12 border border-on-hero-muted md:size-16"
    >
      {src && failed !== src ? (
        <img
          src={src}
          alt=""
          className="size-full object-cover"
          onError={() => setFailed(src)}
        />
      ) : (
        <AvatarFallback className="bg-secondary text-body font-semibold text-secondary-foreground md:text-base">
          {initials(name)}
        </AvatarFallback>
      )}
    </Avatar>
  )
}

/** Loading, unavailable or failed: the band with a plain title, the message under it. */
function State({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <PageBand
        title={title}
        back={BACK}
      />
      <div className={cn(PAGE, "items-start gap-3")}>{children}</div>
    </>
  )
}

function Summary({ value }: { value: PublicSummary }) {
  return (
    <p>
      {value.count > 0 && value.average !== null ? (
        // DESIGN.md › Copy: an average always shows its count
        <>
          <strong>★ {formatAverage(value.average)}</strong>{" "}
          <span className="text-muted-foreground">({value.count} hodnocení)</span>
        </>
      ) : (
        <span className="text-muted-foreground">zatím bez hodnocení</span>
      )}
    </p>
  )
}
