import { useId, type ReactNode } from "react"

import { ROWS } from "@/features/friends/components/FriendRows"

export function FriendRequestSection({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-1"
    >
      <h2
        id={headingId}
        className="text-body font-semibold"
      >
        {title}
      </h2>
      <ul className={ROWS}>{children}</ul>
    </section>
  )
}
