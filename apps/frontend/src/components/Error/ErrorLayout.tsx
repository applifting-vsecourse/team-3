import type { ReactNode } from "react"

import { Seo } from "@/components/Seo"
import { useIsInsideMain } from "@/lib/mainLandmark"

type ErrorLayoutProps = {
  title: string
  description?: ReactNode
  action?: ReactNode
}

/**
 * An error in place of a page: its title in the tab too, not the page before's (QA-A189), and
 * the page's `<main>` unless the layout around already is one.
 */
export function ErrorLayout({ title, description, action }: ErrorLayoutProps) {
  const Landmark = useIsInsideMain() ? "div" : "main"
  return (
    <Landmark className="grid flex-1 place-content-center px-6 py-24 text-center">
      <Seo title={title} />
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      {description ? <p className="mt-3 text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </Landmark>
  )
}
