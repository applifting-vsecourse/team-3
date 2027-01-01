import { Flag } from "lucide-react"

/** „Proč pozornost“: with the flag when people reported it. */
export function DirectoryAttention({ text, isReport }: { text: string | null; isReport: boolean }) {
  if (!text) return <span className="hidden text-muted-foreground lg:inline">–</span>
  return (
    <span className="flex min-w-0 items-center gap-1 text-foreground">
      {isReport ? (
        <Flag
          aria-hidden
          className="size-4 shrink-0"
        />
      ) : null}
      <span className="min-w-0">{text}</span>
    </span>
  )
}
