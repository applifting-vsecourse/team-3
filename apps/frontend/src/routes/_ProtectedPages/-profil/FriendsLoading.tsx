import { Skeleton } from "@/components/ui/skeleton"

export function FriendsLoading() {
  return (
    <div
      role="status"
      aria-label="Načítám lidi, které znáš"
      className="flex flex-col gap-3"
    >
      <Skeleton className="h-9 w-48" />
      {[0, 1, 2].map((i) => (
        <Skeleton
          key={i}
          className="h-14"
        />
      ))}
    </div>
  )
}
