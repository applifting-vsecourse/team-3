import { Skeleton } from "@/components/ui/skeleton"

export function EventDetailSkeleton({ isDesktop }: { isDesktop: boolean }) {
  const heading = (
    <div className="flex flex-col gap-5">
      <Skeleton className="size-16 rounded-lg" />
      <Skeleton className="h-9 w-3/4" />
    </div>
  )
  const panel = (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-2 w-full rounded-full" />
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-10 w-full" />
      {/* the map is 224 px (#373) */}
      <Skeleton className="h-56 rounded-lg" />
    </div>
  )
  return (
    <div
      aria-busy
      aria-label="Načítám akci"
      className={
        isDesktop ? "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-12" : "flex flex-col gap-5"
      }
    >
      <h1 className="sr-only">Detail akce</h1>
      {heading}
      {isDesktop ? (
        <div className="w-100 rounded-2xl border border-card-border p-6">{panel}</div>
      ) : (
        panel
      )}
    </div>
  )
}
