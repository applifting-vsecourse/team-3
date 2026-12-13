import type { Ref } from "react"

import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"

type InlineRadiosProps<T extends string> = {
  /** Its label is `${id}-label`, each option `${id}-${value}`. */
  id: string
  ref: Ref<HTMLDivElement>
  options: readonly { value: T; label: string }[]
  value: T
  onValueChange: (value: T) => void
}

/** A short single choice on one wrapping line; each option a 40 px target. */
export function InlineRadios<T extends string>({
  id,
  ref,
  options,
  value,
  onValueChange,
}: InlineRadiosProps<T>) {
  return (
    <RadioGroup
      aria-labelledby={`${id}-label`}
      ref={ref}
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      className="flex flex-wrap gap-x-5 gap-y-0"
    >
      {options.map((option) => (
        <label
          key={option.value}
          htmlFor={`${id}-${option.value}`}
          className="flex min-h-10 cursor-pointer items-center gap-2 text-sm"
        >
          <RadioGroupItem
            id={`${id}-${option.value}`}
            value={option.value}
          />
          {option.label}
        </label>
      ))}
    </RadioGroup>
  )
}
