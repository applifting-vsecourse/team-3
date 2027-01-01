import { useRef, useState } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { PersonRow } from "@/components/PersonRow/PersonRow"
import { Button } from "@/components/ui/button"
import { personLabel } from "@/lib/person"
import { PRAGUE_TZ } from "@/lib/time"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"
import { useUnblockMember } from "@/features/groups/hooks/useGroupMutations"

/**
 * „Zablokovaní“ (#63): who an admin blocked, the newest first, each with „Odblokovat“ — one
 * tap, nothing is lost by it: they may then join or ask again, as anyone. Shown once someone
 * is blocked, and kept after unblocking the last one, so the focus has somewhere to stay.
 */
export function BlockedList({
  groupId,
  blocked,
}: {
  groupId: string
  blocked: GroupMemberEntry[]
}) {
  const unblock = useUnblockMember(groupId)
  const listRef = useRef<HTMLDivElement>(null)
  const [unblocking, setUnblocking] = useState<ReadonlySet<string>>(new Set())
  const title = `Zablokovaní (${blocked.length})`
  const handle = (entry: GroupMemberEntry) => {
    setUnblocking((rows) => new Set(rows).add(entry.userId))
    unblock.mutate(entry.userId, {
      onSuccess: () => {
        toast.success(`Odblokováno: ${personLabel(entry)}`)
        // the row is gone: the focus stays in the list
        listRef.current?.focus()
      },
      onError: (error: Error) => toast.error(error.message),
      onSettled: () =>
        setUnblocking((rows) => {
          const next = new Set(rows)
          next.delete(entry.userId)
          return next
        }),
    })
  }
  return (
    <section
      aria-labelledby="group-blocked"
      className="flex flex-col gap-4"
    >
      <h2
        id="group-blocked"
        className="type-card-title"
      >
        {title}
      </h2>
      <div
        ref={listRef}
        tabIndex={-1}
        role="region"
        aria-label="Zablokovaní uživatelé"
        className="rounded-2xl border border-card-border bg-card px-4 py-2 text-card-foreground outline-none"
      >
        {blocked.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">Nikdo teď není zablokovaný.</p>
        ) : (
          <ul className="flex flex-col">
            {blocked.map((entry) => (
              <li
                key={entry.userId}
                className="min-w-0"
              >
                <PersonRow
                  name={entry.nickname}
                  fullName={entry.fullName}
                  photoKey={entry.photoKey}
                  userId={entry.userId}
                  description={`Blokace od ${formatBlockedSince(entry.since)}`}
                  className="py-2"
                  endAction={
                    <Button
                      variant="outline"
                      size="lg"
                      className="h-11 px-4"
                      disabled={unblocking.has(entry.userId)}
                      aria-label={`Odblokovat: ${personLabel(entry)}`}
                      onClick={() => handle(entry)}
                    >
                      {unblocking.has(entry.userId) ? <Loader2 className="animate-spin" /> : null}
                      Odblokovat
                    </Button>
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

/** „3. 12.“, or with the year when it isn't this one: when the block began, in Prague time. */
const formatBlockedSince = (since: Date, now: Date = new Date()): string => {
  const pragueYear = (date: Date) =>
    date.toLocaleDateString("cs-CZ", { year: "numeric", timeZone: PRAGUE_TZ })
  return since.toLocaleDateString("cs-CZ", {
    day: "numeric",
    month: "numeric",
    ...(pragueYear(since) === pragueYear(now) ? {} : { year: "numeric" }),
    timeZone: PRAGUE_TZ,
  })
}
