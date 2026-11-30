import { useId } from "react"
import { Link } from "@tanstack/react-router"
import { Info } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import type { AttentionRow } from "@/routes/_ProtectedPages/-moje/attentionRows"

const rowClass = "flex min-h-10 items-center rounded-lg"

/** „Deskovky – 2 žádosti čekají“, the title underlined as the link it is. */
function RowText({ row }: { row: AttentionRow }) {
  return (
    <span>
      <span className="font-semibold underline underline-offset-4">{row.title}</span>
      {` – ${row.reason}`}
      {row.hint ? `. ${row.hint}` : null}
    </span>
  )
}

/**
 * „Vyžaduje pozornost“ on Pořádám (PO-12, #536): the strip that used to sum up the requests
 * (#529), now with every reason to act — requests, an event short of its minimum within 48 h,
 * requests to join a group I run. Each row is one link to where it is decided: the event's
 * detail at its requests or its management (#557), the group's management.
 * Nothing to do: nothing rendered. One banner on the page, no card in it (DESIGN.md › Layout).
 */
export function OrganizerAttention({ rows }: { rows: AttentionRow[] }) {
  const titleId = useId()
  if (rows.length === 0) return null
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
