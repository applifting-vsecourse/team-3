import { useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

const people = (count: number): string => (count === 1 ? "1 člověka" : `${count} lidí`)

/**
 * „Použít pro všechny“. When somebody has their own stars or comment, it asks first: applying
 * overwrites them and there is no way back (QA-A039).
 */
export function ApplyToAllButton({ ownCount, onApply }: { ownCount: number; onApply: () => void }) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="h-11 w-full"
        onClick={() => (ownCount > 0 ? setIsOpen(true) : onApply())}
      >
        Použít pro všechny
      </Button>
      <Dialog
        open={isOpen}
        onOpenChange={setIsOpen}
      >
        <DialogContent shape="question">
          <DialogHeader>
            <DialogTitle>Přepsat vlastní hodnocení u {people(ownCount)}?</DialogTitle>
            <DialogDescription>
              Jejich vlastní hvězdičky a komentáře nahradí hodnocení pro všechny. Vrátit to nepůjde.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Zpět</Button>
            </DialogClose>
            <Button
              onClick={() => {
                onApply()
                setIsOpen(false)
              }}
            >
              Přepsat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
