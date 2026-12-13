import { Search } from "lucide-react"

import { Button } from "@/components/ui/button"

/** The magnifier in the phone's header: opens the search above the chips, or closes it. */
export function SearchToggle({ isOpen, onToggle }: { isOpen: boolean; onToggle: () => void }) {
  return (
    <Button
      variant="ghost"
      aria-expanded={isOpen}
      onClick={onToggle}
      // under 380 px only the magnifier: with the bell the label needs 369 px, and at 320 px the
      // page scrolled sideways; the word stays the button's name
      className="h-10 gap-1.5 px-2 max-[379px]:w-10"
    >
      <Search />
      <span className="max-[379px]:sr-only">Hledat</span>
    </Button>
  )
}
