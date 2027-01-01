import { useMemo, useRef, useState } from "react"
import { Share } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { absoluteLink } from "@/components/ShareLinkButton/ShareLinkButton"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"

import { useShareImages } from "@/features/events/hooks/useShareImages"
import { shareCardText, shareMessage, type ShareableEvent } from "@/features/events/lib/shareCard"

import { ShareEventSheet } from "./ShareEventSheet"

type ShareEventButtonProps = {
  /** The event whose detail is shared — from any page, the management too (review #269). */
  event: ShareableEvent
  /** „Sdílet odkaz“ in the desktop panel (A-05d), „Sdílet“ at the top on a phone (A-05). */
  label: string
  /** In the phone's Header/Sub bar: a quiet ghost. */
  isInBar?: boolean
  /** The management's next step makes it the primary button (#371). */
  variant?: "default" | "outline" | "ghost"
  className?: string
}

/** The detail's path, shared and copied (A-05, D-03d). */
export function eventDetailPath(eventId: string): string {
  return ROUTES.eventDetail.replace("$eventId", encodeURIComponent(eventId))
}

/**
 * Shares the event's detail (Figma A-05, A-05d, D-03; DESIGN.md › Share sheet), as Strava shares
 * an activity: a panel from the bottom on a phone, from the right on desktop, with the event's images to post
 * (a transparent sticker, a 9:16 story, a card) and the link to send.
 * A shared link opens straight on the detail, even without an account (US-03). Built from the
 * event, not the page's URL — on the management that would send a page only the organizer can use.
 */
export function ShareEventButton({
  event,
  label,
  isInBar = false,
  variant,
  className,
}: ShareEventButtonProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const [isOpen, setIsOpen] = useState(false)
  // drawn on the first opening and kept, so the next one is instant
  const [hasOpened, setHasOpened] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)

  const url = absoluteLink(eventDetailPath(event.id))
  const message = useMemo(() => shareMessage(shareCardText(event, url)), [event, url])
  const images = useShareImages(event, url, hasOpened)

  const onOpenChange = (isNowOpen: boolean) => {
    setIsOpen(isNowOpen)
    if (isNowOpen) setHasOpened(true)
  }

  const trigger = (
    <Button
      variant={variant ?? (isInBar ? "ghost" : "outline")}
      size={isInBar ? "sm" : "lg"}
      className={className}
    >
      <Share />
      {label}
    </Button>
  )

  return (
    <Dialog
      open={isOpen}
      onOpenChange={onOpenChange}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        shape="panel"
        // the title, not the first picture's button, so the window starts at its beginning
        onOpenAutoFocus={(focusEvent) => {
          focusEvent.preventDefault()
          titleRef.current?.focus({ preventScroll: true })
        }}
      >
        <DialogHeader>
          {/* focusable only from code, as the start of the window; not a control, so no ring */}
          <DialogTitle
            ref={titleRef}
            tabIndex={-1}
            className="outline-none"
          >
            Sdílet akci
          </DialogTitle>
          <DialogDescription>Pošli partě odkaz, nebo si stáhni obrázek akce.</DialogDescription>
        </DialogHeader>
        <ShareEventSheet
          platform={isDesktop ? "desktop" : "mobile"}
          title={event.title}
          message={message}
          url={url}
          images={images}
        />
      </DialogContent>
    </Dialog>
  )
}
