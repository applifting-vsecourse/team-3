import { Button } from "@/components/ui/button"
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

import type { ToppingState } from "@/features/premium/api/premiumSchemas"
import { formatToppingEnd } from "@/features/premium/lib/premiumCopy"

/** Topped already, started, not public or cancelled: why not, and the way out. */
export function TopEventRefused({ state }: { state: ToppingState }) {
  const { title, text } =
    state.refusal === "ALREADY_PROMOTED" && state.promotedUntil
      ? {
          title: "Akce je topovaná",
          text: `Je nahoře v seznamech do ${formatToppingEnd(state.promotedUntil)}. Pak ji můžeš topovat znovu.`,
        }
      : state.refusal === "EVENT_STARTED"
        ? { title: "Topovat už nejde", text: "Akce už začala." }
        : state.refusal === "EVENT_NOT_PUBLIC"
          ? {
              title: "Topovat nejde",
              text: "Topovat jde jen veřejnou akci, jiné se v seznamech neukazují.",
            }
          : { title: "Topovat nejde", text: "Zrušenou akci topovat nejde." }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{text}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <DialogClose asChild>
          <Button size="lg">Zavřít</Button>
        </DialogClose>
      </DialogFooter>
    </>
  )
}
