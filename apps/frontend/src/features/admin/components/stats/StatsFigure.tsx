import type { ReactNode } from "react"

/** A number with its label above and a line under it (Figma S-03). */
export function StatsFigure({
  label,
  value,
  note,
}: {
  label: string
  value: ReactNode
  note?: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-sm font-semibold">{label}</dt>
      <dd className="type-title">{value}</dd>
      {note ? <dd className="text-sm text-muted-foreground">{note}</dd> : null}
    </div>
  )
}
