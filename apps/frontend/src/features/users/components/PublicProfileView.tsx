import { useState, type ReactNode } from "react"
import { Users } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { ActivityTag } from "@/components/ActivityTag/ActivityTag"
import { BandTabs, BandTabsItem } from "@/components/PageBand/BandTabs"
import { PageBand } from "@/components/PageBand/PageBand"
import { RatingRow } from "@/components/RatingRow/RatingRow"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { commonGroundLine } from "@/lib/commonGround"
import { imageUrl } from "@/lib/image"
import { initials } from "@/lib/initials"
import { PAGE } from "@/lib/pageLayout"
import { formatAverage } from "@/lib/ratingSummary"
import { cn } from "@/lib/utils"

import {
  type PublicOrganizedEvent,
  type PublicProfile,
  type PublicSummary,
  type PublicUpcomingEvent,
} from "@/features/users/api/publicProfile"

// a shared link has no history: back to the events, as before
const BACK = { to: ROUTES.events, fallbackLabel: "Všechny akce" } as const

type PublicTab = "o-mne" | "akce" | "hodnoceni"

/**
 * /uzivatele/:userId (#179, N46): who someone is in the band — the name, between friends the
 * friendship's icon beside it (`bandAction`) — and three tabs on its edge: O mně (what they
 * wrote, their interests), Akce (Kam jde; the visited and the organised events, two columns on
 * desktop) and Hodnocení (as a participant and as an organizer). Any other friendship state
 * (#307, Figma B-07 · Stavy) is a block on top of every tab.
 */
export function PublicProfileView({
  profile,
  isLoading,
  isNotFound,
  error,
  onRetry,
  renderOrganizedEvent,
  blockAction,
  bandAction,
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
  /** The superadmin's „Zablokovat uživatele“ (#68), on top of every tab; the route decides. */
  blockAction?: ReactNode
  /** Beside the name in the band: the friendship's icon with its menu (N46), from the friends feature. */
  bandAction?: ReactNode
  /** An event of Kam jde as its card, from the events feature. */
  renderUpcomingEvent: (event: PublicUpcomingEvent) => ReactNode
  /**
   * A visitor who came through this person's invite (#554): the blurred „Kam jde“ with the way
   * to sign up, from the invites feature. It sits at the top of every tab (on a phone right
   * under the band), and Kam jde below then isn't repeated.
   */
  inviteWall?: ReactNode
  /**
   * „Nahlásit uživatele“ (#542): quiet, at the bottom of every tab; the route decides who gets
   * it, and puts it in the friendship's menu instead whenever that has one (N46).
   */
  report?: ReactNode
  /** „Nahlásit“ under a rating's comment (#67), from the reports feature; the route decides. */
  renderRatingReport?: (rating: PublicProfile["participantRatings"][number]) => ReactNode
}) {
  const [tab, setTab] = useState<PublicTab>("o-mne")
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

  const fullName =
    profile.fullName && profile.fullName !== profile.nickname ? profile.fullName : null
  const commonGround = commonGroundLine(profile.mutualFriendsCount, profile.sharedEventsCount)
  // the invite's wall or the superadmin's block, on top of whichever tab is open
  const notice =
    inviteWall ?? (blockAction ? <div className="lg:max-w-105">{blockAction}</div> : null)
  const tabPanel = cn(PAGE, "gap-12 pb-24")
  const hasNoRatings =
    profile.participantSummary.count === 0 &&
    profile.organizerSummary.count === 0 &&
    profile.eventSummary.count === 0

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setTab(value === "akce" || value === "hodnoceni" ? value : "o-mne")}
      className="gap-0"
    >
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
        // #346: the full name only when the API sends it, i.e. the viewer is close to the person,
        // and not twice when the nickname is the full name (as /profil); under it what the viewer
        // has in common with them (#608, Figma Profil/Co vás spojuje), nothing when nothing
        description={
          fullName || commonGround ? (
            <>
              {fullName ? <span className="block">{fullName}</span> : null}
              {commonGround ? (
                <span className="flex items-center gap-2">
                  <Users
                    aria-hidden
                    className="size-4 shrink-0"
                  />
                  {commonGround}
                </span>
              ) : null}
            </>
          ) : undefined
        }
        action={bandAction}
        tabs={
          <BandTabs aria-label="Profil">
            <BandTabsItem value="o-mne">O mně</BandTabsItem>
            <BandTabsItem value="akce">Akce</BandTabsItem>
            <BandTabsItem value="hodnoceni">Hodnocení</BandTabsItem>
          </BandTabs>
        }
      />
      <TabsContent
        value="o-mne"
        className={tabPanel}
      >
        {notice}
        <section
          className="flex min-w-0 flex-col gap-6"
          aria-labelledby="about"
        >
          {profile.bio ? (
            <div className="flex flex-col gap-2">
              <h2
                id="about"
                className="type-feature"
              >
                O <span className="highlight-keyword">mně</span>
              </h2>
              {/* written by the person: as they wrote it (DESIGN.md › Copy) */}
              <p className="max-w-2xl break-words whitespace-pre-line">{profile.bio}</p>
            </div>
          ) : (
            <h2
              id="about"
              className="sr-only"
            >
              O mně
            </h2>
          )}
          <div className="flex flex-col gap-3">
            <h3
              id="interests"
              className="text-sm font-semibold"
            >
              Koníčky
            </h3>
            {profile.interests.length ? (
              <ul
                aria-labelledby="interests"
                className="flex flex-wrap gap-2"
              >
                {profile.interests.map((interest) => (
                  <li key={interest.id}>
                    <ActivityTag
                      name={interest.name}
                      className="border border-tile-border"
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Zájmy zatím nejsou vyplněné.</p>
            )}
          </div>
        </section>
        {report}
      </TabsContent>
      <TabsContent
        value="akce"
        className={tabPanel}
      >
        {notice}
        {/* two columns on desktop, so no half of the screen stays empty (DESIGN.md › Layout) */}
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-16">
          <div className="flex min-w-0 flex-col gap-12">
            {inviteWall ? null : (
              <UpcomingEvents
                profile={profile}
                renderUpcomingEvent={renderUpcomingEvent}
              />
            )}
            {/* „Pořádá“: the upcoming public events they organize, for anyone (QA, #708) */}
            <OrganizingEvents
              profile={profile}
              renderUpcomingEvent={renderUpcomingEvent}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-12">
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
        </div>
        {report}
      </TabsContent>
      <TabsContent
        value="hodnoceni"
        className={tabPanel}
      >
        {notice}
        {/* nothing to show yet: one line, as the band said it before (#528) */}
        {hasNoRatings ? <p className="text-muted-foreground">Zatím bez hodnocení.</p> : null}
        <div
          className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-16"
          hidden={hasNoRatings}
        >
          <section
            className="flex min-w-0 flex-col gap-4"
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
                  <RatingRow
                    key={rating.id}
                    rating={rating}
                    authorFallback="Organizátor"
                    report={renderRatingReport?.(rating)}
                  />
                ))}
              </ul>
            ) : null}
            {profile.participantSummary.count > profile.participantRatings.length ? (
              <p className="text-sm text-muted-foreground">
                {/* the visited events hidden from this viewer hide the ratings too (QA-A165) */}
                {profile.pastEvents === null
                  ? "Jednotlivá hodnocení vidí jen ti, komu profil ukazuje navštívené akce. Počítají se do průměru."
                  : "Další hodnocení jsou z neveřejných akcí, počítají se jen do průměru."}
              </p>
            ) : null}
          </section>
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
        </div>
        {report}
      </TabsContent>
    </Tabs>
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
            Jen akce, které ještě neskončily a jsou přístupné i tobě.
          </p>
        </>
      )}
    </section>
  )
}

/**
 * „Pořádá“ (QA-A013, Luma „Hosting“, Meetup organizer page): the upcoming public events the
 * person organizes, for everyone — whether to trust an organizer is decided here. A friend
 * already sees them in Kam jde, so only those not there; nothing left, no section.
 */
function OrganizingEvents({
  profile,
  renderUpcomingEvent,
}: {
  profile: PublicProfile
  renderUpcomingEvent: (event: PublicUpcomingEvent) => ReactNode
}) {
  const inKamJde = new Set(
    profile.friendship === "friends" ? (profile.upcomingEvents ?? []).map((event) => event.id) : [],
  )
  const events = profile.organizingEvents.filter((event) => !inKamJde.has(event.id))
  if (events.length === 0) return null
  return (
    <section
      className="flex flex-col gap-4"
      aria-labelledby="organizing-events"
    >
      <h2
        id="organizing-events"
        className="type-feature"
      >
        <span className="highlight-keyword">Pořádá</span>
      </h2>
      {/* grid-cols-1 = minmax(0, 1fr): a long title truncates instead of widening the column */}
      <ul className="grid grid-cols-1 gap-3">
        {events.map((event) => (
          <li key={event.id}>{renderUpcomingEvent(event)}</li>
        ))}
      </ul>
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
