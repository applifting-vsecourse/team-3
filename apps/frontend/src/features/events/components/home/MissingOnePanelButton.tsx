import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"

export function MissingOnePanelButton({ children }: { children: ReactNode }) {
  return (
    <Button
      asChild
      variant="outline"
      className="mt-4 h-11 self-start"
    >
      {children}
    </Button>
  )
}
