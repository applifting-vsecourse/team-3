import { Users } from "lucide-react"

/** „Pořádá“: the group is the organizer shown at the event. */
export function GroupOrganizer({ name }: { name: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-tile-border bg-secondary text-secondary-foreground">
        <Users
          className="size-5"
          aria-hidden
        />
      </span>
      <p className="flex flex-col">
        <span className="text-xs text-muted-foreground">Pořádá</span>
        <span className="text-base">{name} (skupina)</span>
      </p>
    </div>
  )
}
