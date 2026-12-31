import type { ReactNode } from "react"

import { LogoMark } from "@/components/Logo/Logo"

type EmptyStateProps = {
  /** What isn't here yet, without a full stop: „Zatím nemáš nic uloženého“. */
  title: string
  /** One sentence: what would be here, or how it gets here. */
  children: ReactNode
  /** The way on, an `outline` button: the page's own main button stays the only primary. */
  action?: ReactNode
}

/**
 * A list with nothing in it yet (DESIGN.md › Every list has three states): the logo's mark, whose
 * empty ring already says that something is missing, what would be here and at most one way on.
 * No frame, so an empty page doesn't look like a card to open. The title is no heading: the same
 * block stands under an h1, an h2 and in the bell's panel.
 */
export function EmptyState({ title, children, action }: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className="flex flex-col items-center gap-4 px-4 py-6 text-center"
    >
      <LogoMark className="size-12" />
      <div className="flex max-w-90 flex-col gap-1.5">
        <p className="type-card-title text-balance">{title}</p>
        <p className="text-[0.9375rem] text-pretty text-muted-foreground">{children}</p>
      </div>
      {action}
    </div>
  )
}
