import { useId, type RefObject } from "react"
import { Search } from "lucide-react"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type InterestsSearchProps = {
  label: string
  value: string
  onChange: (value: string) => void
  inputRef: RefObject<HTMLInputElement | null>
}

/** The dialog's search, in place above what scrolls. */
export function InterestsSearch({ label, value, onChange, inputRef }: InterestsSearchProps) {
  const id = useId()
  return (
    <div className="flex shrink-0 flex-col gap-1.5">
      <Label
        htmlFor={id}
        className="text-caption font-medium"
      >
        {label}
      </Label>
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          id={id}
          ref={inputRef}
          type="search"
          placeholder="např. volejbal"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 bg-card pl-10"
        />
      </div>
    </div>
  )
}
