import { X } from "lucide-react"

import { Button } from "@/components/ui/button"

type PickedInterestsProps = {
  interests: { id: string; name: string }[]
  onRemove: (id: string) => void
}

/** What is picked, each with a cross to take it back. */
export function PickedInterests({ interests, onRemove }: PickedInterestsProps) {
  return (
    <ul
      className="flex flex-wrap gap-2"
      aria-label="Vybrané zájmy"
    >
      {interests.map(({ id, name }) => (
        <li key={id}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Odebrat zájem ${name}`}
            onClick={() => onRemove(id)}
          >
            {name}
            <X
              aria-hidden
              className="size-4"
            />
          </Button>
        </li>
      ))}
    </ul>
  )
}
