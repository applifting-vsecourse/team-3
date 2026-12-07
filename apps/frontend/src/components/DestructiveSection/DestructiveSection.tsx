import { useId, type ReactNode } from "react"

/**
 * What can't be taken back, last on the page (N39, Figma D-07d, A-05od): its name, one sentence
 * of what follows, and the action as a quiet destructive link-like button — the dialog it opens
 * confirms it. Apart from the everyday actions, so nobody reaches it by habit.
 */
export function DestructiveSection({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-1.5 pt-6"
    >
      <h2
        id={headingId}
        className="text-sm font-semibold"
      >
        {title}
      </h2>
      <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      {children}
    </section>
  )
}

/** The trigger inside: a ghost in `destructive`, no fill on hover, a 40 px target. */
export const DESTRUCTIVE_TRIGGER_CLASS =
  "h-10 self-start px-0 text-base font-normal text-destructive hover:bg-transparent hover:text-destructive hover:underline has-[>svg]:px-0"
