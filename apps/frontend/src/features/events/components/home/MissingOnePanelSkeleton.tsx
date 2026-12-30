import { Skeleton } from "@/components/ui/skeleton"

import { MISSING_ONE_PANEL } from "./missingOnePanelClass"

/** While the sections load: the panel's shape, so the band doesn't jump. */
export function MissingOnePanelSkeleton() {
  return (
    <div
      className={MISSING_ONE_PANEL}
      aria-busy
      aria-label="Načítám akce"
    >
      <Skeleton className="h-45 rounded-none md:h-60" />
      <div className="flex flex-col gap-3 px-6 pt-4.5 pb-5.5">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-7 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-2 w-full" />
        <Skeleton className="mt-2 h-11 w-32" />
      </div>
    </div>
  )
}
