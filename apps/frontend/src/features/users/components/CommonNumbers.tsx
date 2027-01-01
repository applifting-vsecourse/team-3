import { cn } from "@/lib/utils"

/** What two people have in common in big numbers; nothing when there is none. */
export function CommonNumbers({
  numbers,
  className,
}: {
  numbers: { count: number; label: string }[]
  className?: string
}) {
  if (!numbers.length) return null
  return (
    <ul
      aria-label="Co vás spojuje"
      className={cn("grid grid-cols-3 gap-3 lg:flex lg:gap-10", className)}
    >
      {numbers.map(({ count, label }) => (
        <li
          key={label}
          className="flex flex-col"
        >
          <span className="type-date-l">{count}</span>{" "}
          <span className="text-caption text-muted-foreground">{label}</span>
        </li>
      ))}
    </ul>
  )
}
