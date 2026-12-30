import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

import { RecapCard } from "@/features/recap/components/RecapCard"

import { RecapPlusButton } from "./RecapPlusButton"

type RecapStateProps = {
  viewerId: string
  isPending: boolean
  /** The API's reason; undefined when it gave none. */
  code: string | undefined
  onRetry: () => void
  onClose: () => void
}

/** The one card shown while a recap loads, or when it can't be opened: why, and the way on. */
export function RecapState({ viewerId, isPending, code, onRetry, onClose }: RecapStateProps) {
  return isPending ? (
    <div
      aria-busy
      aria-label="Načítám přehled"
      className="flex flex-1 flex-col justify-end gap-3 p-5"
    >
      <Skeleton className="h-10 w-3/4 bg-hero-pattern" />
      <Skeleton className="h-6 bg-hero-pattern" />
    </div>
  ) : code === "PLUS_REQUIRED" ? (
    <RecapCard
      title="Celý rok na pár kartách"
      line="Všechny akce, lidi a místa za rok a graf měsíc po měsíci. Rok v kostce je v tarifu Plus."
      actions={
        <RecapPlusButton
          viewerId={viewerId}
          context="recap"
        />
      }
    />
  ) : code === "RECAP_NOT_FOUND" ? (
    <RecapCard
      title="Tenhle přehled neexistuje"
      line="Vyber si ze seznamu některý z měsíců, které už skončily."
      actions={
        <Button
          size="lg"
          className="h-11"
          onClick={onClose}
        >
          Zobrazit měsíce
        </Button>
      }
    />
  ) : (
    <RecapCard
      title="Přehled se nepodařilo načíst"
      line="Zkus to za chvíli znovu."
      actions={
        <Button
          size="lg"
          className="h-11"
          onClick={onRetry}
        >
          Zkusit znovu
        </Button>
      }
    />
  )
}
