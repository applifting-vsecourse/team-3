import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/** A cell that on a phone joins the lines under the title, and on desktop is its own column. */
export function DirectoryCell({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return <span className={cn("col-start-1 min-w-0 lg:col-start-auto", className)}>{children}</span>
}
