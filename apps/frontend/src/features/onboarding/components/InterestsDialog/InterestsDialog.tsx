import { useRef } from "react"
import { Pencil, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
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
import { DESKTOP_QUERY, FINE_POINTER_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"

import { InterestsBrowser, type InterestsBrowserProps } from "./InterestsBrowser"

const TITLE = "Zájmy"

/**
 * „Upravit“ on the profile's Zájmy card and what it opens: a dialog on desktop, a bottom panel on
 * a phone. Picks go straight into the form; „Hotovo“ and closing both keep them, only the form's
 * „Uložit změny“ saves.
 */
export function InterestsDialog(props: Omit<InterestsBrowserProps, "searchRef" | "searchLabel">) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const hasFinePointer = useMediaQuery(FINE_POINTER_QUERY)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  // with a finger the keyboard would cover the choice, so the title gets the focus instead
  const focusOnOpen = (event: Event) => {
    event.preventDefault()
    const target = hasFinePointer ? searchRef.current : titleRef.current
    target?.focus({ preventScroll: true })
  }

  const trigger = (
    <Button
      type="button"
      variant="ghost"
      className="min-h-11"
      aria-label="Upravit zájmy"
    >
      <Pencil aria-hidden /> Upravit
    </Button>
  )
  const done = (
    <Button
      type="button"
      className="min-h-11 w-full shrink-0 font-semibold"
    >
      Hotovo
    </Button>
  )

  if (isDesktop) {
    return (
      <Dialog>
        <DialogTrigger asChild>{trigger}</DialogTrigger>
        <DialogContent
          aria-describedby={undefined}
          onOpenAutoFocus={focusOnOpen}
          className="flex h-170 flex-col overflow-hidden rounded-2xl border-card-border sm:max-w-208"
        >
          <DialogTitle
            ref={titleRef}
            tabIndex={-1}
            className="type-card-heading outline-none"
          >
            {TITLE}
          </DialogTitle>
          <InterestsBrowser
            {...props}
            searchRef={searchRef}
            searchLabel="Najdi třeba volejbal, deskovky nebo běh"
          />
          <DialogClose asChild>{done}</DialogClose>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Drawer>
      <DrawerTrigger asChild>{trigger}</DrawerTrigger>
      <DrawerContent
        aria-describedby={undefined}
        onOpenAutoFocus={focusOnOpen}
        // almost the whole screen: the choice is long, and its height doesn't jump between steps
        className="h-[calc(100dvh-3.75rem)] gap-4 px-4 pb-4 data-[vaul-drawer-direction=bottom]:mt-15 data-[vaul-drawer-direction=bottom]:max-h-none data-[vaul-drawer-direction=bottom]:rounded-t-2xl"
      >
        <DrawerHeader className="-mr-3 -mb-4 flex-row items-center p-0">
          <DrawerTitle
            ref={titleRef}
            tabIndex={-1}
            className="flex-1 text-left type-card-heading outline-none"
          >
            {TITLE}
          </DrawerTitle>
          <DrawerClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label="Zavřít"
            >
              <X className="size-5" />
            </Button>
          </DrawerClose>
        </DrawerHeader>
        <InterestsBrowser
          {...props}
          searchRef={searchRef}
          searchLabel="Najdi třeba volejbal nebo deskovky"
        />
        <DrawerClose asChild>{done}</DrawerClose>
      </DrawerContent>
    </Drawer>
  )
}
