import { placementCount } from "@/features/premium/lib/placementCopy"

type PlacementPeopleProps = { newPeople: number; pendingCount: number }

/** „+3 / noví lidé“ on a row's right, or the requests that wait when nobody is new. */
export function PlacementPeople({ newPeople, pendingCount }: PlacementPeopleProps) {
  const { figure, label } = placementCount({ newPeople, pendingCount })
  return (
    <span className="flex shrink-0 flex-col items-end whitespace-nowrap">
      <span className="font-heading text-[1.75rem] leading-none font-extrabold">{figure}</span>
      <span className="text-caption text-muted-foreground">{label}</span>
    </span>
  )
}
