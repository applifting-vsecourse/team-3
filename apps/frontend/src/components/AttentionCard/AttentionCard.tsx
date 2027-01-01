import { useId, type ReactNode } from "react"

/**
 * „Vyžaduje pozornost“ (Figma of the same name): what waits for the signed-in user to decide, on
 * top of the list it comes from. One white card, its rows (`AttentionRow`) under each other on a
 * phone, on desktop side by side across the whole card, without lines. Nothing waiting: the caller renders nothing.
 */
export function AttentionCard({ children }: { children: ReactNode }) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-1 rounded-2xl border border-card-border bg-card p-4"
    >
      <h2
        id={titleId}
        className="type-card-title"
      >
        Vyžaduje pozornost
      </h2>
      <ul className="grid md:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))] md:gap-x-6">
        {children}
      </ul>
    </section>
  )
}
