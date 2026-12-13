import { useId, type ReactNode } from "react"
import { Link } from "@tanstack/react-router"
import { CalendarDays, ChevronDown, ExternalLink, Star, UserRound, Users } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { CardTag } from "@/components/CardTag/CardTag"
import { StatusBadge } from "@/components/StatusBadge/StatusBadge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { cn } from "@/lib/utils"

import type { QueueTarget } from "@/features/admin/api/reportQueueApi"
import { PersonLink, ReportedRatingText } from "@/features/admin/components/ReportedRating"
import { countLabel, dateLabel, shortDateLabel } from "@/features/admin/lib/directory"
import {
  earlierLabel,
  eventContextLine,
  reasonLabel,
  reasonsLabel,
  reportDateLabel,
  reportersLabel,
  TYPE_LABELS,
  waitLabel,
} from "@/features/admin/lib/reportQueue"

/** The desktop columns (Figma S-01d): the heads use the same grid. */
export const QUEUE_GRID =
  "lg:grid-cols-[1.75rem_minmax(0,2.2fr)_minmax(0,0.8fr)_minmax(0,2fr)_minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,0.7fr)_1rem]"

// links stand above the chevron's reach over the row
const LINK = "relative z-10 font-semibold text-foreground underline underline-offset-4"

const ICONS: Record<QueueTarget["targetType"], ReactNode> = {
  event: <CalendarDays />,
  user: <UserRound />,
  group: <Users />,
  rating: <Star />,
  participant_rating: <Star />,
}

type ReportTargetRowProps = {
  target: QueueTarget
  now: Date
  isExpanded: boolean
  onToggle: () => void
  /** Open targets on desktop: the checkbox for „Zamítnout vybrané“. */
  selection: { isSelected: boolean; onChange: (isSelected: boolean) => void } | null
  /** An open target's decision; null for the closed ones. */
  decisions: ReactNode
}

/**
 * One reported target of the queue (#71, Figma S-01d, S-01): what it is, why, how many, who
 * reported it and how long it waits; expanded, what people wrote, the context and the decision.
 * A table row on desktop, a card on a phone. The chevron is the row's control, and its
 * reach covers the row: a click anywhere but the links and the checkbox does the same.
 */
export function ReportTargetRow({
  target,
  now,
  isExpanded,
  onToggle,
  selection,
  decisions,
}: ReportTargetRowProps) {
  const detailId = useId()
  const name = targetName(target)
  return (
    <li
      className={cn(
        // a phone: one card per target (Figma S-01), the open one darker with a dark edge
        "max-lg:rounded-2xl max-lg:border max-lg:border-card-border max-lg:bg-card max-lg:px-4",
        isExpanded && "bg-accent max-lg:border-foreground max-lg:bg-accent",
      )}
    >
      <div
        className={cn(
          "relative grid grid-cols-[minmax(0,1fr)_1.5rem] items-center gap-x-3 gap-y-1 py-4 text-sm lg:gap-y-0 lg:py-3",
          QUEUE_GRID,
          !isExpanded && "lg:hover:bg-accent",
        )}
      >
        <span className="hidden lg:flex lg:pl-1">
          {selection ? (
            <Checkbox
              aria-label={`Vybrat: ${name}`}
              // above the chevron's reach over the row
              className="relative z-10"
              checked={selection.isSelected}
              onCheckedChange={(checked) => selection.onChange(checked === true)}
            />
          ) : null}
        </span>
        <span className="col-start-1 flex min-w-0 items-center gap-2 lg:col-start-auto">
          <span
            aria-hidden
            className="shrink-0 text-muted-foreground [&_svg]:size-4"
          >
            {ICONS[target.targetType]}
          </span>
          <TargetTitle target={target} />
        </span>
        <span className="col-start-1 text-muted-foreground lg:col-start-auto lg:text-foreground">
          {TYPE_LABELS[target.targetType]}
          <span className="lg:hidden"> · {reasonsLabel(target.reasons)}</span>
        </span>
        <span className="hidden min-w-0 lg:block">{reasonsLabel(target.reasons)}</span>
        <span className="col-start-1 lg:col-start-auto">
          <CardTag
            kind="reported"
            label={`${target.count} nahlášení`}
          />
        </span>
        <span className="col-start-1 min-w-0 text-muted-foreground lg:col-start-auto">
          {reportersLabel(target.reports)}
          <span className="lg:hidden">
            {" · "}
            {target.closed ? decidedLabel(target) : `čeká ${waitLabel(target.oldestAt, now)}`}
          </span>
        </span>
        <span className="hidden lg:block">
          {target.closed ? shortDateLabel(target.closed.at) : waitLabel(target.oldestAt, now)}
        </span>
        <Button
          variant="ghost"
          size="icon"
          aria-expanded={isExpanded}
          aria-controls={detailId}
          aria-label={`${isExpanded ? "Sbalit" : "Rozbalit"}: ${name}`}
          onClick={onToggle}
          // its reach covers the whole row: a click anywhere but a link or the checkbox expands
          className="col-start-2 row-span-6 row-start-1 size-6 text-muted-foreground after:absolute after:inset-0 lg:col-start-auto lg:row-span-1 lg:row-start-auto"
        >
          <ChevronDown className={cn("transition-transform", isExpanded && "rotate-180")} />
        </Button>
      </div>
      {isExpanded ? (
        <TargetDetail
          id={detailId}
          target={target}
          decisions={decisions}
        />
      ) : null}
    </li>
  )
}

/** What the chevron and the checkbox name: the title or the name, a rating by its author. */
const targetName = (target: QueueTarget): string => {
  if (target.rating) return `hodnocení od ${target.rating.author.name}`
  return target.targetLabel ?? `${TYPE_LABELS[target.targetType].toLowerCase()}, který už není`
}

const decidedLabel = (target: QueueTarget): string =>
  target.closed ? `rozhodnuto ${shortDateLabel(target.closed.at)}` : ""

/**
 * The target, one click from where to act (PO 1. 12.: „aby se to všechno propojilo“): the event's
 * detail, the group's page, the user's profile, a rating by its author. A blocked user's profile
 * is „nenalezeno“ (review #545): the name with its state, no link. Gone: a line.
 */
function TargetTitle({ target }: { target: QueueTarget }) {
  const label = target.targetLabel
  if (target.rating) {
    return <span className="font-semibold">Hodnocení · {target.rating.author.name}</span>
  }
  if (label === null) {
    return (
      <span className="font-semibold text-muted-foreground">
        {target.targetType === "user"
          ? "Účet je zrušený"
          : target.targetType === "event" || target.targetType === "group"
            ? `${TYPE_LABELS[target.targetType]} už neexistuje`
            : "Hodnocení už neexistuje"}
      </span>
    )
  }
  const state =
    target.targetState === "blocked"
      ? "Zablokováno"
      : target.targetState === "deactivated"
        ? target.targetType === "group"
          ? "Neaktivní"
          : "Deaktivovaná"
        : null
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      {target.targetState === "blocked" ? (
        <span className="font-semibold">{label}</span>
      ) : (
        <TargetLink target={target}>{label}</TargetLink>
      )}
      {state ? <StatusBadge status={{ kind: "moderation", label: state, tone: "dark" }} /> : null}
    </span>
  )
}

function TargetLink({ target, children }: { target: QueueTarget; children: ReactNode }) {
  if (target.targetType === "event") {
    return (
      <Link
        to={ROUTES.eventDetail}
        params={{ eventId: target.targetId }}
        className={LINK}
      >
        {children}
      </Link>
    )
  }
  if (target.targetType === "group") {
    return (
      <Link
        to={ROUTES.groupDetail}
        params={{ groupId: target.targetId }}
        className={LINK}
      >
        {children}
      </Link>
    )
  }
  return (
    <Link
      to={ROUTES.userProfile}
      params={{ userId: target.targetId }}
      className={LINK}
    >
      {children}
    </Link>
  )
}

/** Expanded (Figma S-01d): „Co lidé napsali“ beside „Souvislosti“ and the decision. */
function TargetDetail({
  id,
  target,
  decisions,
}: {
  id: string
  target: QueueTarget
  decisions: ReactNode
}) {
  return (
    <div
      id={id}
      className="grid gap-6 pt-1 pb-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10 lg:pl-10"
    >
      <section className="flex flex-col gap-3">
        <h3 className="text-caption font-semibold text-muted-foreground">Co lidé napsali</h3>
        {target.targetType === "rating" || target.targetType === "participant_rating" ? (
          <ReportedRatingText
            rating={target.rating}
            reported={target.reports[0]?.reported ?? null}
          />
        ) : null}
        <ul className="flex flex-col gap-4">
          {target.reports.map((report) => (
            <li
              key={report.id}
              className="flex flex-col gap-0.5 border-l-2 border-border pl-4"
            >
              <p className="font-semibold">{reasonLabel(report.reason)}</p>
              {report.note ? (
                <p className="break-words whitespace-pre-line">„{report.note}“</p>
              ) : (
                <p className="text-muted-foreground">Bez komentáře</p>
              )}
              <p className="text-caption text-muted-foreground">
                {report.reporter.name} · {reportDateLabel(report.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-3">
        <h3 className="text-caption font-semibold text-muted-foreground">Souvislosti</h3>
        <Context target={target} />
        {/* closed, the latest intervention may be the decision itself (review #698): it says
            what was decided and why instead */}
        {target.closed ? null : <p>{earlierLabel(target)}</p>}
        <TargetLinks target={target} />
        {target.closed ? (
          <div className="flex flex-col gap-0.5">
            {target.closed.note ? (
              <p className="break-words whitespace-pre-line">„{target.closed.note}“</p>
            ) : null}
            <p className="text-muted-foreground">
              Rozhodnuto {dateLabel(target.closed.at)}
              {target.closed.by ? ` · ${target.closed.by.name}` : null}
            </p>
          </div>
        ) : decisions ? (
          <div className="flex flex-col gap-3 pt-2">
            <p className="text-caption font-semibold text-muted-foreground">
              Rozhodnutí vyřídí{" "}
              {target.count === 1
                ? "nahlášení"
                : `všechna ${countLabel(target.count, ["nahlášení", "nahlášení", "nahlášení"])}`}
            </p>
            {decisions}
          </div>
        ) : null}
      </section>
    </div>
  )
}

const OTHER_OPEN = [
  "další otevřené nahlášení",
  "další otevřená nahlášení",
  "dalších otevřených nahlášení",
] as const

function Context({ target }: { target: QueueTarget }) {
  const { context, responsible } = target
  const others =
    target.otherOpen > 0 ? ` · ${countLabel(target.otherOpen, OTHER_OPEN)} u stejného člověka` : ""
  return (
    <>
      {context?.kind === "event" ? <p>{eventContextLine(context)}</p> : null}
      {context?.kind === "group" ? (
        <p>{countLabel(context.members, ["člen", "členové", "členů"])}</p>
      ) : null}
      {context?.kind === "user" ? <p>Účet od {dateLabel(context.since)}</p> : null}
      {responsible && responsible.role !== "self" && responsible.role !== "author" ? (
        <p>
          {responsible.role === "organizer" ? "Pořádá" : "Spravuje"}{" "}
          <PersonLink person={responsible} />
          {others}
        </p>
      ) : others ? (
        <p>{others.slice(3)}</p>
      ) : null}
    </>
  )
}

/** „Detail akce“ and the profile of whom a block would hit (Figma S-01d). */
function TargetLinks({ target }: { target: QueueTarget }) {
  const eventId =
    target.targetType === "event" && target.targetLabel !== null
      ? target.targetId
      : target.rating?.event.id
  const profile = target.responsible
  const profileLabel =
    profile?.role === "organizer"
      ? "Profil organizátora"
      : profile?.role === "admin"
        ? "Profil správce"
        : profile?.role === "author"
          ? "Profil autora"
          : "Veřejný profil"
  return (
    <div className="flex flex-wrap gap-2">
      {eventId ? (
        <Button
          variant="outline"
          asChild
        >
          <Link
            to={ROUTES.eventDetail}
            params={{ eventId }}
          >
            <ExternalLink />
            Detail akce
          </Link>
        </Button>
      ) : null}
      {target.targetType === "group" && target.targetLabel !== null ? (
        <Button
          variant="outline"
          asChild
        >
          <Link
            to={ROUTES.groupDetail}
            params={{ groupId: target.targetId }}
          >
            <ExternalLink />
            Stránka skupiny
          </Link>
        </Button>
      ) : null}
      {profile ? (
        <Button
          variant="ghost"
          asChild
        >
          <Link
            to={ROUTES.userProfile}
            params={{ userId: profile.id }}
          >
            <UserRound />
            {profileLabel}
          </Link>
        </Button>
      ) : null}
    </div>
  )
}
