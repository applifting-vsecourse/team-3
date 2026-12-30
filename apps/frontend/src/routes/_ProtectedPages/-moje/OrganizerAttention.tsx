import { useId } from "react"
import { Link } from "@tanstack/react-router"
import { Info } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

import type { AttentionRow } from "./attentionRows"
import { PromotionTip } from "./PromotionTip"

const rowClass = "flex min-h-10 items-center rounded-lg"

/** „Deskovky – 2 žádosti čekají“, the title underlined as the link it is. */
function RowText({ row }: { row: AttentionRow }) {
  return (
    <span>
      <span className="font-semibold underline underline-offset-4">{row.title}</span>
      {` – ${row.reason}`}
    </span>
  )
}

/**
 * „Vyžaduje pozornost“ on Pořádám (PO-12, #536): the strip that used to sum up the requests
 * (#529), now with every reason to act — requests, an event short of its minimum within 48 h,
 * requests to join a group I run. Each row is one link to where it is decided: the event's
 * detail, at its requests when some wait (#557), the group's management. Under it the tip that
 * an event short of people can be promoted. Nothing to do and no tip: nothing rendered. One
 * banner on the page, no card in it (DESIGN.md › Layout).
 */
export function OrganizerAttention({
  rows,
  hasPromotionTip = false,
}: {
  rows: AttentionRow[]
  hasPromotionTip?: boolean
}) {
  const titleId = useId()
  if (rows.length === 0 && !hasPromotionTip) return null
  return (
    <div className="flex flex-col gap-5">
      {rows.length > 0 ? (
        <AttentionBanner
          rows={rows}
          titleId={titleId}
        />
      ) : null}
      {hasPromotionTip ? <PromotionTip /> : null}
    </div>
  )
}

function AttentionBanner({ rows, titleId }: { rows: AttentionRow[]; titleId: string }) {
  return (
    <Alert
      variant="info"
      role="region"
      aria-labelledby={titleId}
    >
      <Info />
      <AlertTitle id={titleId}>Vyžaduje pozornost</AlertTitle>
      <AlertDescription>
        <ul className="flex w-full flex-col">
          {rows.map((row) => (
            <li key={`${row.kind}-${row.id}`}>
              {row.kind === "event" ? (
                <Link
                  to={ROUTES.eventDetail}
                  params={{ eventId: row.id }}
                  hash={row.anchor}
                  className={rowClass}
                >
                  <RowText row={row} />
                </Link>
              ) : (
                <Link
                  to="/skupiny/$groupId/sprava"
                  params={{ groupId: row.id }}
                  className={rowClass}
                >
                  <RowText row={row} />
                </Link>
              )}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  )
}
