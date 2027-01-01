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
      className="flex flex-col pt-8"
    >
      {/* a part of the members' section, under its „Členové“ */}
      <h3
        id="group-blocked"
        className="text-lg font-semibold tracking-tight"
      >
        {title}
      </h3>
      <div
        ref={listRef}
        tabIndex={-1}
        role="region"
        aria-label="Zablokovaní uživatelé"
        className="@container outline-none"
      >
        {blocked.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">Nikdo teď není zablokovaný.</p>
        ) : (
          <ul className="grid gap-x-12 gap-y-4 pt-3 @2xl:grid-cols-2">
            {blocked.map((entry) => (
              <li
                key={entry.userId}
                className="min-w-0"
              >
                <PersonRow
                  name={entry.nickname}
                  fullName={entry.fullName}
                  userId={entry.userId}
                  description={`Blokace od ${formatBlockedSince(entry.since)}`}
                  endAction={
                    <Button
                      variant="outline"
                      size="lg"
                      className="px-4"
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
