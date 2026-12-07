import type { ReactNode } from "react"
import { useNavigate } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { BandTabs, BandTabsItem } from "@/components/PageBand/BandTabs"
import { PageBand } from "@/components/PageBand/PageBand"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

export type AdminTab = "nahlaseni" | "akce-a-lide"

const TAB_ROUTES = {
  nahlaseni: ROUTES.admin,
  "akce-a-lide": ROUTES.adminDirectory,
} as const

type AdminPageProps = {
  tab: AdminTab
  /** The band's line for the tab shown. */
  description: string
  /** Open reports, in the pill of Nahlášení; left out while not known. */
  openReports?: number
  children: ReactNode
  className?: string
}

/**
 * „Správa HobbyHubu“ (Adela's design approved by the PO, #353, #71): the band with the tabs
 * Nahlášení and Akce a lidé, each its own address (/sprava, /sprava/akce-a-lide), like Moje.
 * Statistiky come with their own PR (#353).
 */
export function AdminPage({ tab, description, openReports, children, className }: AdminPageProps) {
  const navigate = useNavigate()
  return (
    <Tabs
      value={tab}
      // replace, as Moje: switching tabs shouldn't fill the back button
      onValueChange={(value) => void navigate({ to: TAB_ROUTES[value as AdminTab], replace: true })}
      className="gap-0"
    >
      <PageBand
        variant="section"
        title="Správa HobbyHubu"
        // Figma S-02, S-02u: the band without the phone's corner motif
        hasCornerMotif={false}
        description={description}
      >
        <BandTabs>
          <BandTabsItem
            value="nahlaseni"
            count={openReports}
          >
            Nahlášení
          </BandTabsItem>
          <BandTabsItem value="akce-a-lide">Akce a lidé</BandTabsItem>
        </BandTabs>
      </PageBand>
      <TabsContent
        value={tab}
        className={cn(PAGE, className)}
      >
        {children}
      </TabsContent>
    </Tabs>
  )
}
