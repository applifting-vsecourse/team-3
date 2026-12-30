import { Checkbox } from "@/components/ui/checkbox"

/** Figma: Picker row/Activity; „Bojová umění · judo“ when a synonym found it. */
export function ActivityRow({
  name,
  matchedKeyword,
  hint,
  isChecked,
  onToggle,
}: {
  name: string
  matchedKeyword?: string
  hint?: string
  isChecked: boolean
  onToggle: () => void
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-4 py-2 hover:bg-accent">
      <Checkbox
        checked={isChecked}
        onCheckedChange={onToggle}
      />
      <span className="flex-1 text-base">
        {name}
        {matchedKeyword ? <span className="text-muted-foreground"> · {matchedKeyword}</span> : null}
      </span>
      {hint ? <span className="text-sm text-muted-foreground">{hint}</span> : null}
    </label>
  )
}
