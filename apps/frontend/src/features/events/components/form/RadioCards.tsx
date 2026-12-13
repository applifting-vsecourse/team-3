import type { Ref } from "react"

import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { cn } from "@/lib/utils"

export type RadioCardOption<T extends string> = { value: T; title: string; hint: string }

type RadioCardsProps<T extends string> = {
  /** The `useId` of the field: its label is `${id}-label`, each card `${id}-${value}`. */
  id: string
  ref: Ref<HTMLDivElement>
  options: RadioCardOption<T>[]
  value: T
  onValueChange: (value: T) => void
  isDisabled?: boolean
}

/** A radio group whose options are cards with a hint. */
export function RadioCards<T extends string>({
  id,
  ref,
  options,
  value,
  onValueChange,
  isDisabled,
}: RadioCardsProps<T>) {
  return (
    <RadioGroup
      // a <label for> can't name a radiogroup; this does
      aria-labelledby={`${id}-label`}
      ref={ref}
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      disabled={isDisabled}
      className="gap-2"
    >
      {options.map((option) => (
        <label
          key={option.value}
          htmlFor={`${id}-${option.value}`}
          className={cn(
            "flex items-start gap-3 rounded-lg border border-border bg-card px-4 py-3 transition-colors",
            isDisabled ? "cursor-not-allowed" : "cursor-pointer hover:bg-accent",
            value === option.value && "border-foreground",
          )}
        >
          <RadioGroupItem
            id={`${id}-${option.value}`}
            value={option.value}
          />
          <span className="flex flex-col">
            <span className="text-sm font-semibold">{option.title}</span>
            <span className="text-sm text-muted-foreground">{option.hint}</span>
          </span>
        </label>
      ))}
    </RadioGroup>
  )
}
