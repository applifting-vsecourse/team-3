import { Skeleton } from "@/components/ui/skeleton"

export function ListsSkeleton() {
  return (
    <div
      className="flex flex-col gap-3"
      aria-busy
      aria-label="Načítám členy a žádosti"
    >
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="flex items-center gap-3 py-3"
        >
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      ))}
    </div>
  )
}
