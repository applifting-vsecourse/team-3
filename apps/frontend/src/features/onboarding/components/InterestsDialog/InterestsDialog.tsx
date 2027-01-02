import { useRef } from "react"
import { Pencil } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { FINE_POINTER_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"

import { InterestsBrowser, type InterestsBrowserProps } from "./InterestsBrowser"

const TITLE = "Zájmy"

/**
 * „Upravit“ on the profile's Zájmy card and what it opens: a side panel on desktop, a bottom panel on
 * a phone. Picks go straight into the form; „Hotovo“ and closing both keep them, only the form's
 * „Uložit změny“ saves.
 */
export function InterestsDialog(props: Omit<InterestsBrowserProps, "searchRef" | "searchLabel">) {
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
      className="min-h-11 w-full shrink-0 font-semibold md:w-auto md:self-start"
    >
      Hotovo
    </Button>
  )

  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        onOpenAutoFocus={focusOnOpen}
        shape="panel"
        bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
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
