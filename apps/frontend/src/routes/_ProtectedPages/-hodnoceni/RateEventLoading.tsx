import { Skeleton } from "@/components/ui/skeleton"

export function RateEventLoading() {
  return (
    <div
      role="status"
      aria-label="Načítám hodnocení"
      className="grid gap-6 md:grid-cols-2 md:gap-12"
    >
      <div className="flex flex-col gap-6">
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
      <Skeleton className="h-32" />
    </div>
  )
}
