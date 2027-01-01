import type { ComponentProps } from "react"
import { ChevronRight } from "lucide-react"

import { PersonRow } from "@/components/PersonRow/PersonRow"
import { Button } from "@/components/ui/button"

/**
 * A person's row that does something as a whole. The button is the chevron, its area reaches over
 * the row: a button around the row would read out everything in it as its name.
 */
export function PersonRowButton({
  person,
  description,
  label,
  onSelect,
  ...props
}: {
  person: Pick<ComponentProps<typeof PersonRow>, "name" | "fullName" | "photoKey">
  description: string
  label: string
  onSelect: () => void
} & { "data-member-actions"?: string }) {
  return (
    <div className="-mx-2 rounded-lg px-2 has-[button:focus-visible]:ring-[3px] has-[button:focus-visible]:ring-ring has-[button:hover]:bg-accent">
      <PersonRow
        {...person}
        description={description}
        className="py-2"
        endAction={
          <Button
            {...props}
            variant="ghost"
            aria-label={label}
            className="size-4 p-0 before:absolute before:inset-0 before:-mx-2 before:content-[''] hover:bg-transparent focus-visible:ring-0 has-[>svg]:px-0"
            onClick={onSelect}
          >
            <ChevronRight aria-hidden />
          </Button>
        }
      />
    </div>
  )
}
