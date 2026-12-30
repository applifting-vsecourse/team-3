import { Button } from "@/components/ui/button"

// Muted, not lime: lime is for what you can do (DESIGN.md, „Plno“ is muted);
// a disabled lime button reads as broken.
export function FullEventButton() {
  return (
    <Button
      variant="outline"
      size="lg"
      disabled
    >
      Plno
    </Button>
  )
}
