import { useEffect, useRef, useState } from "react"
import { Search } from "lucide-react"

import { Input } from "@/components/ui/input"
import { DEBOUNCE_MS } from "@/lib/time"
import { cn } from "@/lib/utils"

// typing settles before the list is asked again

type SearchFieldProps = {
  /** `?q=` of the page. */
  value: string | undefined
  /** The search as typed, trimmed; undefined when empty. */
  onChange: (q: string | undefined) => void
  /** The field's name and placeholder: „Hledat akci nebo aktivitu“, „Hledat skupinu“. */
  label: string
  /** Phone: the field opened from the header's „Hledat“ takes the focus. */
  isAutoFocused?: boolean
  className?: string
}

/**
 * A list's text search as a pill in its filter bar (#57, Figma A-02d; /skupiny #535). It writes
 * `?q=` once typing stops (Enter at once); the list's API ignores case and diacritics.
 */
export function SearchField({
  value,
  onChange,
  label,
  isAutoFocused,
  className,
}: SearchFieldProps) {
  const [text, setText] = useState(value ?? "")
  // what this field last wrote to the URL
  const [sent, setSent] = useState(value ?? "")
  // the last `?q=` this field saw. The URL catches up only after the navigation, so a
  // render can still carry the old value: only a new value that this field didn't send
  // came from outside („Zrušit vše“, back) and replaces the text (review #279).
  const [seen, setSeen] = useState(value ?? "")
  if ((value ?? "") !== seen) {
    setSeen(value ?? "")
    if ((value ?? "") !== sent) {
      setSent(value ?? "")
      setText(value ?? "")
    }
  }
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })

  const send = (raw: string) => {
    const q = raw.trim()
    if (q === sent) return
    setSent(q)
    onChangeRef.current(q || undefined)
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      const q = text.trim()
      if (q === sent) return
      setSent(q)
      onChangeRef.current(q || undefined)
    }, DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [text, sent])

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault()
        send(text)
      }}
      className={cn("relative", className)}
    >
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-label={label}
        placeholder={label}
        maxLength={100}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- opened on purpose from the header's „Hledat“
        autoFocus={isAutoFocused}
        // Figma: a pill like the chips beside it; 16 px on phones, or iOS zooms in
        className="h-9 rounded-full bg-background pl-9 text-base md:text-sm"
      />
    </form>
  )
}
