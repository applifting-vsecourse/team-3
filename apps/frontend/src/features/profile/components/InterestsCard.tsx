import type { ReactNode } from "react"

/** Zájmy on /profil/upravit: what is picked and „Upravit“, the choice itself is in a dialog. */
export function InterestsCard({
  picked,
  edit,
}: {
  picked: { id: string; name: string }[]
  /** „Upravit“ with its dialog, from the route. */
  edit: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-card-border bg-card px-4 pt-2 pb-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">Zájmy</h3>
        {edit}
      </div>
      {picked.length > 0 ? (
        <ul
          aria-label="Vybrané zájmy"
          className="flex flex-wrap gap-2"
        >
          {picked.map(({ id, name }) => (
            <li
              key={id}
              className="rounded-full border border-tile-border bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground"
            >
              {name}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Vyber, co tě baví. Podle toho ti ukážeme akce a parťáky.
        </p>
      )}
    </div>
  )
}
