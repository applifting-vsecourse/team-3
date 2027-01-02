import { Skeleton } from "@/components/ui/skeleton"

export function ReportQueueSkeleton() {
  return (
    <div
      className="flex flex-col gap-3"
      aria-busy
      aria-label="Načítám nahlášení"
    >
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-14 w-full" />
    </div>
  )
}
