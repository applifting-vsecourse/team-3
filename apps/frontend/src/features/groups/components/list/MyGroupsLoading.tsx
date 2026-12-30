import { GROUP_GRID, GroupCardSkeleton } from "./GroupList"

/** The cards' places while my groups load. */
export function MyGroupsLoading() {
  return (
    <div
      className={GROUP_GRID}
      aria-busy
      aria-label="Načítám moje skupiny"
    >
      {[0, 1, 2].map((i) => (
        <GroupCardSkeleton key={i} />
      ))}
    </div>
  )
}
