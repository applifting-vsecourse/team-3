import { useState } from "react"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import {
  PurchaseSteps,
  type PurchaseStep,
} from "@/features/premium/components/payment/PurchaseSteps"

import { PromoteEventBody } from "./PromoteEventBody"
import { TopEventBody } from "./TopEventBody"

/** The dialog's two services (#69, #104): on top of the list, or shown to the people it fits. */
export type VisibilityTab = "topping" | "promotion"

/**
 * The dialog's inside, mounted while it is open (each opening starts on `defaultTab`): the two
 * tabs, or a purchase started in one of them in their place.
 */
export function VisibilityTabs({
  eventId,
  viewerId,
  defaultTab,
  tabs,
  missingToMin,
  onTopped,
  onDone,
}: {
  eventId: string
  viewerId: string
  defaultTab: VisibilityTab
  tabs: { value: VisibilityTab; label: string }[]
  missingToMin: number
  onTopped?: () => void
  onDone: () => void
}) {
  const [tab, setTab] = useState<VisibilityTab>(defaultTab)
  // buying inside the dialog (PO 7. 12.); after paying the tab behind says what is true now
  const [purchase, setPurchase] = useState<PurchaseStep | null>(null)
  const buy = (step: PurchaseStep) => setPurchase(step)

  if (purchase) {
    return (
      <PurchaseSteps
        viewerId={viewerId}
        step={purchase}
        onStepChange={setPurchase}
        context={tab}
        eventId={eventId}
        continueLabel={tab === "promotion" ? "Promovat akci" : "Topovat akci"}
        onContinue={() => setPurchase(null)}
      />
    )
  }

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setTab(value as VisibilityTab)}
      className="gap-4"
    >
      {/* the dialog's „×“ sits at the end of this row, not over the tabs; it is 10 px higher than
          the dialog's padding, so the row moves up to its line */}
      <p className="-mt-2.5 pr-8 text-sm text-muted-foreground">Zviditelnit akci</p>
      {/* the picked one dark, as „Měsíčně / Ročně“: the kit's grey on grey is 1.1:1 */}
      <TabsList className="w-full rounded-full border border-control-border bg-card p-1 group-data-[orientation=horizontal]/tabs:h-auto">
        {tabs.map(({ value, label }) => (
          <TabsTrigger
            key={value}
            value={value}
            className="h-10 rounded-full data-[state=active]:bg-foreground data-[state=active]:font-semibold data-[state=active]:text-background group-data-[variant=default]/tabs-list:data-[state=active]:shadow-none"
          >
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent
        value="topping"
        className="flex flex-col gap-4"
      >
        <TopEventBody
          eventId={eventId}
          viewerId={viewerId}
          onTopped={onTopped}
          onDone={onDone}
          onBuy={buy}
        />
      </TabsContent>
      <TabsContent
        value="promotion"
        className="flex flex-col gap-4"
      >
        <PromoteEventBody
          eventId={eventId}
          viewerId={viewerId}
          missingToMin={missingToMin}
          onPromoted={onTopped}
          onDone={onDone}
          onBuy={buy}
        />
      </TabsContent>
    </Tabs>
  )
}
