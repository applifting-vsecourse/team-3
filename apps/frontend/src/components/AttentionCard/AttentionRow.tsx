import { Link, type LinkProps } from "@tanstack/react-router"
import { ChevronRight, UserPlus, Users } from "lucide-react"

import { cn } from "@/lib/utils"

type AttentionRowProps = {
  /** `requests`: somebody waits for an answer. `missing`: too few people, lime as „Chybí 2“. */
  kind: "requests" | "missing"
  title: string
  /** „2 žádosti čekají“, „zítra v 18:00, do minima chybí 2“ */
  reason: string
  /** Where it is decided. */
  link: Pick<LinkProps, "to" | "params" | "hash">
}

/** One row of `AttentionCard`: the whole of it is the link, the arrow says so. */
export function AttentionRow({ kind, title, reason, link }: AttentionRowProps) {
  const Icon = kind === "missing" ? Users : UserPlus
  return (
    <li className="min-w-0">
      <Link
        {...link}
        className="-mx-2 flex h-full items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent"
      >
        <span
          aria-hidden
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl border",
            kind === "missing"
              ? "border-primary-edge bg-primary text-primary-foreground"
              : "border-tile-border bg-secondary text-secondary-foreground",
          )}
        >
          <Icon className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
          <span className="font-semibold">
            {title}
            {/* a screen reader reads both as one name of the link: the pause belongs between them */}
            <span className="sr-only">,</span>
          </span>{" "}
          <span className="text-muted-foreground">{reason}</span>
        </span>
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0"
        />
      </Link>
    </li>
  )
}
