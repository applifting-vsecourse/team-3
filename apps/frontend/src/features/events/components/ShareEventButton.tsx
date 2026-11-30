import { useMemo, useRef, useState } from "react"
import { Share, X } from "lucide-react"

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
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"

import { ShareEventSheet } from "@/features/events/components/ShareEventSheet"
import { useShareImages } from "@/features/events/hooks/useShareImages"
import { shareCardText, shareMessage, type ShareableEvent } from "@/features/events/lib/shareCard"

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

const SHEET_TITLE = "Sdílet akci"

/**
 * Shares the event's detail (Figma A-05, A-05d, D-03; DESIGN.md › Share sheet), as Strava shares
 * an activity: a bottom sheet on a phone, a dialog on desktop, with the event's images to post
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
  const content = { title: event.title, message, url, images }

  if (isDesktop) {
    return (
      <Dialog
        open={isOpen}
        onOpenChange={onOpenChange}
      >
        <DialogTrigger asChild>{trigger}</DialogTrigger>
        <DialogContent className="border-card-border sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="type-card-heading">{SHEET_TITLE}</DialogTitle>
            <DialogDescription>Pošli partě odkaz, nebo si stáhni obrázek akce.</DialogDescription>
          </DialogHeader>
          <ShareEventSheet
            platform="desktop"
            {...content}
          />
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Drawer
      open={isOpen}
      onOpenChange={onOpenChange}
    >
      <DrawerTrigger asChild>{trigger}</DrawerTrigger>
      <DrawerContent
        aria-describedby={undefined}
        className="border-card-border"
        // vaul leaves the focus on the button behind the sheet
        onOpenAutoFocus={(focusEvent) => {
          focusEvent.preventDefault()
          titleRef.current?.focus({ preventScroll: true })
        }}
      >
        <DrawerHeader className="flex-row items-center gap-2 px-4 py-2">
          {/* focusable only from code, as the start of the sheet; not a control, so no ring */}
          <DrawerTitle
            ref={titleRef}
            tabIndex={-1}
            className="flex-1 text-left type-card-heading outline-none"
          >
            {SHEET_TITLE}
          </DrawerTitle>
          <DrawerClose asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Zavřít"
            >
              <X className="size-6" />
            </Button>
          </DrawerClose>
        </DrawerHeader>
        <div className="min-h-0 overflow-y-auto px-4 pb-6">
          <ShareEventSheet
            platform="mobile"
            {...content}
          />
        </div>
      </DrawerContent>
    </Drawer>
  )
}
