import type { ReactNode } from "react"
import { useNavigate } from "@tanstack/react-router"

import { CreateButton } from "@/components/CreateButton/CreateButton"
import { BandTabs, BandTabsItem } from "@/components/PageBand/BandTabs"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { PAGE_WITH_NAV } from "@/lib/pageLayout"
import { requestsWaitingLabel } from "@/lib/requestCount"
import { cn } from "@/lib/utils"

export type MySection = "akce" | "skupiny"

type MyPageProps = {
  section: MySection
  /** The band's line for the chip shown (Figma C-01d…C-05d). */
  description: string
  /** The page's primary: „Založit akci“ / „Založit skupinu“. */
  create: { label: string; to: "/akce/nova" | "/skupiny/nova" }
  /** Requests to join the groups I run; 0 while unknown. */
  groupRequests: number
  /** The chips and their content. */
  children: ReactNode
}

/**
 * „Moje“ (Figma C-01…C-05, #304): the events and the groups of the signed-in user in one
 * place. The band has the tabs Akce / Skupiny, each its own address (/moje/akce,
 * /moje/skupiny); the page under them has the chips, which count what they list.
 */
export function MyPage({ section, description, create, groupRequests, children }: MyPageProps) {
  const navigate = useNavigate()

  // the heading names the section shown, as the document title does (#596)
  const title = section === "akce" ? "Moje akce" : "Moje skupiny"

  return (
    <>
      <Seo title={title} />
      <Tabs
        value={section}
        // replace, as the chips: switching tabs shouldn't fill the back button
        onValueChange={(value) =>
          void navigate({ to: value === "skupiny" ? "/moje/skupiny" : "/moje/akce", replace: true })
        }
        className="gap-0"
      >
        <PageBand
          variant="section"
          title={title}
          description={description}
          action={
            <CreateButton
              {...create}
              placement="band"
            />
          }
        >
          <BandTabs>
            {/* no count of what the tab lists: a union of the chips would match none of them.
                Only what waits for a decision, since „Moje“ always opens on Akce */}
            <BandTabsItem value="akce">Akce</BandTabsItem>
            <BandTabsItem
              value="skupiny"
              waiting={{ count: groupRequests, label: requestsWaitingLabel(groupRequests) }}
            >
              Skupiny
            </BandTabsItem>
          </BandTabs>
        </PageBand>
        <TabsContent
          value={section}
          // the bottom navigation and the floating primary must not cover the last card
          className={cn(PAGE_WITH_NAV, "gap-5")}
        >
          {children}
        </TabsContent>
        <CreateButton
          {...create}
          placement="floating"
        />
      </Tabs>
    </>
  )
}
