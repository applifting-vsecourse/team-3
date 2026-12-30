import { Skeleton } from "@/components/ui/skeleton"

export function RateParticipantsLoading() {
  return (
    <div
      role="status"
      aria-label="Načítám účastníky"
      className="grid gap-8 md:grid-cols-2 md:gap-12"
    >
      <div className="flex flex-col gap-6">
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="h-48" />
      </div>
      <Skeleton className="h-64" />
    </div>
  )
}
