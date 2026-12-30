import type { ReactNode } from "react"

import { LogoMark } from "@/components/Logo/Logo"

/** The label with the small logo: „Teď chybí jeden · za 2 dny“. */
export function MissingOnePanelLabel({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-caption font-semibold text-secondary-foreground">
      <LogoMark className="size-4.5" />
      {children}
    </p>
  )
}
