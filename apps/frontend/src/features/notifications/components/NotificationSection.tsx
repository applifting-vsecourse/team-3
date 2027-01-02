import { useId } from "react"

import { cn } from "@/lib/utils"

import type { AppNotification } from "@/features/notifications/api/notificationsSchemas"
import { NotificationRow } from "@/features/notifications/components/NotificationRow"
import { useOpenNotification } from "@/features/notifications/hooks/useOpenNotification"

type NotificationSectionProps = {
  heading: string
  /** Under the panel's h2 they are h3, under the page's h1 h2. */
  headingLevel: 2 | 3
  items: AppNotification[]
  now: Date
  isWaiting?: boolean
  onNavigate?: () => void
}

/** „Čeká na tebe (2)“, „Dnes“…: a heading and its rows, spaced apart, without lines between. */
export function NotificationSection({
  heading,
  headingLevel,
  items,
  now,
  isWaiting,
  onNavigate,
}: NotificationSectionProps) {
  const { open, openAux } = useOpenNotification(onNavigate)
  // the panel and the page can both be in the DOM: the headings' ids must differ
  const id = useId()
  const Heading = headingLevel === 2 ? "h2" : "h3"
  return (
    <section
      aria-labelledby={id}
      // the page has its own space above the first one
      className={cn("pt-4", headingLevel === 2 && "first:pt-0")}
    >
      <Heading
        id={id}
        className="pb-1 type-card-heading"
      >
        {heading}
      </Heading>
      <ul aria-labelledby={id}>
        {items.map((item) => (
          <NotificationRow
            key={item.id}
            item={item}
            now={now}
            isWaiting={isWaiting}
            onOpen={open}
            onOpenAux={openAux}
          />
        ))}
      </ul>
    </section>
  )
}
