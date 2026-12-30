import { useId, type ReactNode } from "react"
import { CalendarDays, ChevronDown, Star, UserRound, Users } from "lucide-react"

import { CardTag } from "@/components/CardTag/CardTag"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { cn } from "@/lib/utils"

import type { QueueTarget } from "@/features/admin/api/reportQueueApi"
import { shortDateLabel } from "@/features/admin/lib/directory"
import {
  reasonsLabel,
  reportersLabel,
  TYPE_LABELS,
  waitLabel,
} from "@/features/admin/lib/reportQueue"

import { ReportTargetDetail } from "./ReportTargetDetail"
import { ReportTargetTitle } from "./ReportTargetTitle"

/** The desktop columns (Figma S-01d): the heads use the same grid. */
export const QUEUE_GRID =
  "lg:grid-cols-[1.75rem_minmax(0,2.2fr)_minmax(0,0.8fr)_minmax(0,2fr)_minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,0.7fr)_1rem]"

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
          <ReportTargetTitle target={target} />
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
        <ReportTargetDetail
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
