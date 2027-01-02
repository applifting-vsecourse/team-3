import { Button } from "@/components/ui/button"

import { PaidSurface } from "./PaidSurface"

type PaidUnverifiedProps = { isChecking: boolean; onCheck: () => void }

/**
 * The server couldn't be asked (no network, no answer). The payment may well be paid, so the
 * page offers to check the same one again and no way to a new purchase.
 */
export function PaidUnverified({ isChecking, onCheck }: PaidUnverifiedProps) {
  return (
    <PaidSurface isCentered>
      <div
        role="status"
        className="flex flex-col gap-3"
      >
        <h1 className="type-title text-balance max-xs:text-2xl">Platbu se teď nepodařilo ověřit</h1>
        <p className="text-body text-balance md:text-[17px]">
          Zatím nevíme, jak dopadla. Než začneš novou, zkontroluj prosím tuhle znovu.
        </p>
      </div>
      <Button
        size="lg"
        className="h-11 w-full max-w-[360px] text-body font-semibold xs:mt-4"
        disabled={isChecking}
        aria-busy={isChecking}
        onClick={onCheck}
      >
        Zkontrolovat znovu
      </Button>
    </PaidSurface>
  )
}
