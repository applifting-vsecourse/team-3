import { useId, type RefObject } from "react"
import { Search } from "lucide-react"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function ActivitySearchField({
  value,
  onChange,
  onEnter,
  inputRef,
}: {
  value: string
  onChange: (value: string) => void
  onEnter: () => void
  inputRef: RefObject<HTMLInputElement | null>
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>Hledat aktivitu</Label>
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          ref={inputRef}
          id={id}
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return
            e.preventDefault()
            onEnter()
          }}
          placeholder="např. nohejbal"
          autoComplete="off"
          className="h-11 pl-9"
        />
      </div>
    </div>
  )
}
