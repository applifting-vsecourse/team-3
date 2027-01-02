import * as React from "react"
import { XIcon } from "lucide-react"
import { Dialog as DialogPrimitive } from "radix-ui"
import { useComposedRefs } from "radix-ui/internal"

import { Button } from "@/components/ui/button"
import { useKeyboardInset } from "@/hooks/useKeyboardInset"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import { usePullDown, usePullDownAnywhere } from "@/hooks/usePullDown"
import { markWindowOpen } from "@/lib/openWindows"
import { cn } from "@/lib/utils"

/** For the window's own ways out: a button that can't close it now shouldn't look like it can. */
const IsSendingContext = React.createContext(false)

function Dialog({
  isSending = false,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root> & {
  /** What was confirmed is on its way: closing would hide whether it went through, so it waits. */
  isSending?: boolean
}) {
  return (
    <IsSendingContext value={isSending}>
      <DialogPrimitive.Root
        data-slot="dialog"
        onOpenChange={(isOpen) => {
          if (isOpen || !isSending) onOpenChange?.(isOpen)
        }}
        {...props}
      />
    </IsSendingContext>
  )
}

function DialogTrigger({ ...props }: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return (
    <DialogPrimitive.Trigger
      data-slot="dialog-trigger"
      {...props}
    />
  )
}

function DialogPortal({ ...props }: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return (
    <DialogPrimitive.Portal
      data-slot="dialog-portal"
      {...props}
    />
  )
}

function DialogClose({ disabled, ...props }: React.ComponentProps<typeof DialogPrimitive.Close>) {
  const isSending = React.use(IsSendingContext)
  return (
    <DialogPrimitive.Close
      data-slot="dialog-close"
      disabled={isSending || disabled}
      {...props}
    />
  )
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!",
        className,
      )}
      {...props}
    />
  )
}

/**
 * How a window looks (DESIGN.md › Windows). It is one component at every width and only its classes
 * change, so turning a tablet neither closes it nor loses what was typed.
 * - `panel`: content or a field. From the bottom on a phone, from the right on desktop.
 * - `question`: a short question or a result. From the bottom on a phone, a small one in the
 *   middle on desktop.
 * - `required`: a question that must be answered; it covers the bottom navigation too.
 * - `free`: not a window of this kind (the guide, a photo opened full size); in the middle.
 */
type DialogShape = "panel" | "question" | "required" | "free"

const FROM_BOTTOM =
  "max-md:inset-x-0 max-md:rounded-t-2xl max-md:border-x-0 max-md:border-b-0 max-md:data-[state=closed]:slide-out-to-bottom-8 max-md:data-[state=open]:slide-in-from-bottom-8"
const IN_THE_MIDDLE =
  "md:top-[calc((100dvh-var(--keyboard))/2)] md:left-[50%] md:max-h-[calc(100dvh-var(--keyboard)-2rem)] md:max-w-[440px] md:translate-x-[-50%] md:translate-y-[-50%] md:rounded-2xl md:data-[state=closed]:zoom-out-95 md:data-[state=open]:zoom-in-95"

const SHAPE_CLASS: Record<DialogShape, string> = {
  panel: cn(
    FROM_BOTTOM,
    "md:top-0 md:right-0 md:bottom-(--keyboard) md:max-w-[520px] md:border-y-0 md:border-r-0 md:data-[state=closed]:slide-out-to-right-16 md:data-[state=open]:slide-in-from-right-16",
  ),
  question: cn(FROM_BOTTOM, IN_THE_MIDDLE),
  required: cn(FROM_BOTTOM, IN_THE_MIDDLE),
  free: "grid gap-4 overflow-y-auto overscroll-contain p-6 top-[50%] left-[50%] max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] rounded-2xl data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 sm:max-w-lg",
}

/** The part that scrolls; the handle and the cross stay in view over it. */
const BODY_CLASS =
  "grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto wrap-break-word overscroll-contain p-6 scroll-pb-24 group-data-[has-handle=true]/dialog:max-md:pt-1 md:group-data-[shape=panel]/dialog:content-start md:group-data-[shape=panel]/dialog:gap-6 md:group-data-[shape=panel]/dialog:p-10 md:group-data-[shape=panel]/dialog:[&>form]:gap-6"

/** In the page only while the window is open, unlike `DialogContent` itself. */
function OpenWindowMark({ openerRef }: { openerRef: React.RefObject<Element | null> }) {
  // read while it is first drawn: a field with autoFocus has the focus before any effect runs
  const [opener] = React.useState(() => document.activeElement)
  React.useEffect(() => {
    openerRef.current = opener
    return markWindowOpen()
  }, [opener, openerRef])
  return null
}

/** In the page only while the window is open, as `OpenWindowMark`. */
function PullDownArea({
  windowRef,
  onPull,
  onClose,
}: {
  windowRef: React.RefObject<HTMLDivElement | null>
  onPull: (distance: number) => void
  onClose: () => void
}) {
  usePullDownAnywhere(windowRef, onPull, onClose)
  return null
}

/** On a phone a window ends above the bottom navigation, or above the keyboard while typing. */
function phoneClass(shape: DialogShape, isKeyboardOpen: boolean, coversNavigation: boolean) {
  if (shape === "free") return undefined
  if (isKeyboardOpen) {
    return "max-md:bottom-(--keyboard) max-md:max-h-[calc(100dvh-var(--keyboard)-1rem)]"
  }
  return coversNavigation
    ? "max-md:bottom-0 max-md:max-h-[calc(100dvh-4rem)]"
    : "max-md:bottom-16 max-md:max-h-[calc(100dvh-8rem)]"
}

/** Over a window that covers the bottom navigation nothing has to stay above it. */
const OVER_COVERING = "max-md:[body:has([data-covers-navigation=true])_&]:bottom-0"

function DialogContent({
  className,
  children,
  shape,
  // a short question has a button that means staying („Zpět“), so it needs no cross
  showCloseButton = shape === "panel" || shape === "free",
  coversNavigation = shape === "required" || shape === "free",
  bodyClassName,
  style,
  ref,
  onCloseAutoFocus,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  /** Always said, so a window with content never ends up as a small one without a cross. */
  shape: DialogShape
  showCloseButton?: boolean
  /** On a phone: a question over a screen that covers the bottom navigation itself (the guide). */
  coversNavigation?: boolean
  /** For a window whose own part scrolls, not the whole content (a filter). */
  bodyClassName?: string
}) {
  const isSending = React.use(IsSendingContext)
  const content = React.useRef<HTMLDivElement>(null)
  const closer = React.useRef<HTMLButtonElement>(null)
  const opener = React.useRef<Element>(null)
  const contentRef = useComposedRefs(ref, content)
  const pull = (distance: number) => {
    if (content.current) content.current.style.translate = distance ? `0 ${distance}px` : ""
  }
  const close = () => closer.current?.click()
  const pullDown = usePullDown(pull, close)
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const keyboard = useKeyboardInset()
  const hasHandle = shape === "panel" || shape === "question"

  React.useEffect(() => {
    const field = document.activeElement
    if (keyboard && content.current?.contains(field)) field?.scrollIntoView({ block: "nearest" })
  }, [keyboard])

  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay
        className={cn(
          // while sending it covers the bottom navigation: leaving would take the window with it,
          // and nobody would learn that it failed
          hasHandle && !isSending && !coversNavigation && ["max-md:bottom-16", OVER_COVERING],
        )}
      />
      {/* never taller than the screen: on a small phone or turned sideways the title and the
          dialog's button scroll into view instead of being out of reach (QA-A457) */}
      <DialogPrimitive.Content
        ref={contentRef}
        data-slot="dialog-content"
        data-shape={shape}
        data-closable={showCloseButton}
        data-has-handle={hasHandle}
        data-covers-navigation={coversNavigation}
        style={{ ...style, "--keyboard": `${keyboard}px` } as React.CSSProperties}
        className={cn(
          "group/dialog fixed z-50 w-full border border-card-border bg-background shadow-lg duration-200 outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!",
          shape !== "free" && "flex flex-col overflow-hidden",
          SHAPE_CLASS[shape],
          phoneClass(shape, keyboard > 0, coversNavigation),
          hasHandle && keyboard === 0 && OVER_COVERING,
          className,
        )}
        // Radix gives the focus back only to a `DialogTrigger`, and most windows are opened by a
        // state; a window whose opener may be gone by then says itself where the focus goes
        onCloseAutoFocus={(event) => {
          onCloseAutoFocus?.(event)
          const from = opener.current
          if (event.defaultPrevented || !(from instanceof HTMLElement)) return
          if (!from.isConnected || from === document.body) return
          event.preventDefault()
          // the page didn't move under the window, so the opener is where it was
          from.focus({ preventScroll: true })
        }}
        {...props}
      >
        <OpenWindowMark openerRef={opener} />
        {hasHandle && (
          <>
            <div
              aria-hidden
              data-slot="dialog-handle"
              className="mx-auto flex h-6 w-32 shrink-0 touch-none justify-center pt-2.5 md:hidden"
              {...pullDown}
            >
              <div className="h-1 w-10 rounded-full bg-control-border" />
            </div>
            <DialogPrimitive.Close
              ref={closer}
              hidden
            />
            {isDesktop ? null : (
              <PullDownArea
                windowRef={content}
                onPull={pull}
                onClose={close}
              />
            )}
          </>
        )}
        {shape === "free" ? (
          children
        ) : (
          <div
            data-slot="dialog-body"
            className={cn(
              BODY_CLASS,
              // the buttons' strip carries the bottom edge itself: a sticky one stops at the padding
              "has-data-[slot=dialog-footer]:pb-0 md:group-data-[shape=panel]/dialog:has-data-[slot=dialog-footer]:pb-0",
              bodyClassName,
            )}
          >
            {children}
          </div>
        )}
        {showCloseButton && (
          <DialogClose className="absolute top-4 right-4 rounded-xs opacity-70 ring-offset-background transition-opacity group-data-[shape=panel]/dialog:top-5.75 group-data-[shape=panel]/dialog:right-4.5 group-data-[shape=panel]/dialog:rounded-full group-data-[shape=panel]/dialog:bg-background group-data-[shape=panel]/dialog:p-1.5 group-data-[shape=panel]/dialog:text-muted-foreground group-data-[shape=panel]/dialog:opacity-100 group-data-[shape=question]/dialog:top-7 group-data-[shape=question]/dialog:right-6 before:absolute before:-inset-3 before:content-[''] group-data-[shape=panel]/dialog:before:-inset-1.5 hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none disabled:opacity-40 data-[state=open]:bg-accent data-[state=open]:text-muted-foreground md:group-data-[shape=panel]/dialog:top-9.25 md:group-data-[shape=panel]/dialog:right-8.5 md:group-data-[shape=question]/dialog:top-6.5 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5">
            <XIcon />
            <span className="sr-only">Zavřít</span>
          </DialogClose>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        "flex flex-col gap-4 group-data-[shape=free]/dialog:gap-2 md:group-data-[shape=panel]/dialog:gap-6",
        className,
      )}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      // a refusal's toast on a phone sits above the buttons, not over them
      data-toast-clear
      className={cn(
        // the main button stays in view while longer content scrolls under it
        "sticky bottom-0 z-10 -mt-2 flex flex-wrap justify-end gap-2 bg-background pt-2 pb-6 md:group-data-[shape=panel]/dialog:justify-start md:group-data-[shape=panel]/dialog:pb-10 [&>*]:min-h-11 max-md:[&>*]:flex-[1_1_calc(50%-0.25rem)]",
        className,
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogClose asChild>
          <Button variant="outline">Zavřít</Button>
        </DialogClose>
      )}
    </div>
  )
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "type-card-heading group-data-[closable=true]/dialog:pr-8 md:group-data-[shape=panel]/dialog:type-window-title",
        className,
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
