import { useEffect, useState, type ReactNode } from "react"

import { TabBar, TabBarItem } from "@/components/TabBar/TabBar"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import { cn } from "@/lib/utils"

const OPEN_TAB_EVENT = "hobbyhub:open-management-tab"

/**
 * Opens a tab of the page's management, wherever the asking button is (the detail's main action
 * sits outside the section), and scrolls its list into view (QA-A285, QA-A286). A button, not a
 * link to `#zadosti`: a native jump to a fragment writes a history entry the router can't read
 * (state null), which broke „Zpět“, and a second tap on the same anchor changed nothing.
 */
export function openManagementTab(value: string, scrollToId: string) {
  window.dispatchEvent(new CustomEvent<string>(OPEN_TAB_EVENT, { detail: value }))
  // once the panel is shown: an inactive one is display:none on a phone
  requestAnimationFrame(() => {
    document.getElementById(scrollToId)?.scrollIntoView({ block: "start" })
  })
}

type ManagementTab = {
  value: string
  /** The tab's label on a phone, with its count: „Žádosti (2)“. */
  label: string
  content: ReactNode
  /**
   * Left out of the page, but still mounted — e.g. the group's requests while the admin is
   * alone (#371), so a request arriving later shows without anything mounting again.
   */
  isHidden?: boolean
}

type ManagementTabsProps = {
  tabs: ManagementTab[]
  /**
   * The tab a phone opens on; the first one that isn't hidden by default. When it changes later
   * (a link to `#zadosti` while the participants are open, #557), the phone switches to it.
   */
  defaultValue?: string
}

/**
 * The two lists of a management page (Figma D-03, D-07; #371): tabs on a phone, one under the
 * other on desktop. One tree for both — only CSS hides the tabs and the inactive panel — so
 * nothing mounts again when the window crosses 768 px and an open dialog (rejecting a
 * request…) stays open (#316). The lists keep their own headings, hidden on a phone, where the
 * tab names them. On desktop, with no tabs to show, the panels drop the tab semantics: a
 * screen reader hears two lists with their headings, not panels of tabs that aren't there.
 */
export function ManagementTabs({ tabs, defaultValue }: ManagementTabsProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const shown = tabs.filter((tab) => !tab.isHidden)
  const [value, setValue] = useState(defaultValue ?? shown[0]?.value)
  // a new tab asked for (the anchor changed): follow it while rendering, not in an effect
  const [askedFor, setAskedFor] = useState(defaultValue)
  if (defaultValue !== askedFor) {
    setAskedFor(defaultValue)
    if (defaultValue) setValue(defaultValue)
  }
  // openManagementTab: every tap switches, also to the tab the anchor asked for before
  const shownValues = shown.map((tab) => tab.value).join(" ")
  useEffect(() => {
    const open = (event: Event) => {
      const asked = (event as CustomEvent<string>).detail
      if (shownValues.split(" ").includes(asked)) setValue(asked)
    }
    window.addEventListener(OPEN_TAB_EVENT, open)
    return () => window.removeEventListener(OPEN_TAB_EVENT, open)
  }, [shownValues])
  return (
    <Tabs
      value={value}
      onValueChange={setValue}
      className="md:gap-8"
    >
      {/* one list left: its own heading names it, a single tab would only repeat it */}
      <TabBar
        className="md:hidden"
        hidden={shown.length < 2}
      >
        {tabs.map((tab) => (
          <TabBarItem
            key={tab.value}
            value={tab.value}
            hidden={tab.isHidden}
            // N39 (Verča 4. 12.): no grey line under the tabs, the chosen one keeps its underline
            className="border-transparent"
          >
            {tab.label}
          </TabBarItem>
        ))}
      </TabBar>
      {tabs.map((tab) => (
        <TabsContent
          key={tab.value}
          value={tab.value}
          // mounted while inactive: switching the layout or the tab loses no state (#316)
          forceMount
          className={cn(
            "pt-4 data-[state=inactive]:max-md:hidden md:pt-0",
            shown.length < 2 && "pt-0",
            tab.isHidden && "hidden",
          )}
          {...(isDesktop || shown.length < 2
            ? // no tabs on the page: no Tab stop of its own, no panel of a tab
              { tabIndex: -1, role: undefined, "aria-labelledby": undefined }
            : {})}
        >
          {tab.content}
        </TabsContent>
      ))}
    </Tabs>
  )
}
