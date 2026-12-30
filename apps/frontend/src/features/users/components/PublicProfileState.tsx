import type { ReactNode } from "react"

import { PageBand } from "@/components/PageBand/PageBand"
import { PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { PROFILE_BACK } from "@/features/users/lib/profileBack"

/** Loading, unavailable or failed: the band with a plain title, the message under it. */
export function PublicProfileState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <PageBand
        title={title}
        back={PROFILE_BACK}
      />
      <div className={cn(PAGE, "items-start gap-3")}>{children}</div>
    </>
  )
}
