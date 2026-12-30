import { Button } from "@/components/ui/button"
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

import type { PromotionState } from "@/features/premium/api/premiumSchemas"
import { formatToppingEnd } from "@/features/premium/lib/premiumCopy"

export function PromoteEventRefused({ state }: { state: PromotionState }) {
  const { title, text } =
    state.refusal === "ALREADY_RECOMMENDED" && state.recommendedUntil
      ? {
          title: "Akce je promovaná",
          text: `Lidé se stejným zájmem v okolí ji vidí se štítkem „Promováno“ do ${formatToppingEnd(state.recommendedUntil)}.`,
        }
      : state.refusal === "EVENT_STARTED"
        ? { title: "Promovat už nejde", text: "Akce už začala." }
        : state.refusal === "EVENT_NOT_PUBLIC"
          ? { title: "Promovat nejde", text: "Promovat jde jen veřejnou akci." }
          : state.refusal === "EVENT_FULL"
            ? { title: "Promovat nejde", text: "Akce je plná, další místo na ní není." }
            : { title: "Promovat nejde", text: "Zrušenou akci promovat nejde." }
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
