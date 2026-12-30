import { RotateCw } from "lucide-react"

import { Button } from "@/components/ui/button"

/**
 * „Hledat v této oblasti“ (Figma A-02, A-03ad): over the map at the top, after the map was
 * moved — on a phone 12 px under the search and chips floating there (A-02, A-02k, A-03a;
 * #288), never under them.
 */
export function AreaSearchButton({
  topInset = 0,
  onClick,
}: {
  topInset?: number
  onClick: () => void
}) {
  return (
    <Button
      variant="outline"
      onClick={onClick}
      style={topInset > 0 ? { top: topInset } : undefined}
      className="absolute top-0 left-1/2 z-[1000] mt-3 h-10 -translate-x-1/2 bg-background shadow-md"
    >
      <RotateCw />
      Hledat v této oblasti
    </Button>
  )
}
