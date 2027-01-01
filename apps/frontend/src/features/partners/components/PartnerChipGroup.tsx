import { useId, type ReactNode } from "react"

/** One group of chips with its quiet label; the label names the list for a screen reader. */
export function PartnerChipGroup({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId()
  return (
    <div className="flex flex-col gap-2">
      <p
        id={titleId}
        className="text-caption font-semibold"
      >
        {title}
      </p>
      <ul
        aria-labelledby={titleId}
        className="flex flex-wrap gap-2"
      >
        {children}
      </ul>
    </div>
  )
}
