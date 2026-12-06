import type { ReactNode } from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { Plus } from "lucide-react"

import { BandTabs, BandTabsItem } from "@/components/PageBand/BandTabs"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

export type MySection = "akce" | "skupiny"

type MyPageProps = {
  section: MySection
  /** The band's line for the chip shown (Figma C-01d…C-05d). */
  description: string
  /** The page's primary: „Založit akci“ / „Založit skupinu“. */
  create: { label: string; to: "/akce/nova" | "/skupiny/nova" }
  /** The chips and their content. */
  children: ReactNode
}

/**
 * „Moje“ (Figma C-01…C-05, #304): the events and the groups of the signed-in user in one
 * place. The band has the tabs Akce / Skupiny, each its own address (/moje/akce,
 * /moje/skupiny); the page under them has the chips, which count what they list.
 */
export function MyPage({ section, description, create, children }: MyPageProps) {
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
          isMarkFull
          title={title}
          description={description}
          action={
            <Button
              asChild
              size="lg"
              // mobile: floats above the bottom navigation
              data-toast-clear
              className="fixed right-4 bottom-20 z-30 h-11 shadow-md md:static md:shadow-none"
            >
              <Link to={create.to}>
                <Plus />
                {create.label}
              </Link>
            </Button>
          }
        >
          <BandTabs>
            {/* no count on the band (#469): its union of Přihlášen and Pořádám matched no chip;
                the chips under it count what they list */}
            <BandTabsItem value="akce">Akce</BandTabsItem>
            <BandTabsItem value="skupiny">Skupiny</BandTabsItem>
          </BandTabs>
        </PageBand>
        <TabsContent
          value={section}
          className={cn(
            PAGE,
            // the floating primary must not cover the last card
            "gap-5 pb-24",
          )}
        >
          {children}
        </TabsContent>
      </Tabs>
    </>
  )
}
