import { useId, type ReactNode } from "react"

/**
 * One of the two columns, side by side on desktop. On mobile the column is `contents`, so the
 * fields of both columns interleave by their `order` and keep the one field order of a phone.
 */
export function FormColumn({ heading, children }: { heading: string; children: ReactNode }) {
  const headingId = useId()
  return (
    <div
      role="group"
      aria-labelledby={headingId}
      className="contents md:flex md:flex-col md:gap-5"
    >
      <h2
        id={headingId}
        className="hidden type-card-heading md:block"
      >
        {heading}
      </h2>
      {children}
    </div>
  )
}
