import { LogoMark } from "@/components/Logo/Logo"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

import { RecapCard } from "@/features/recap/components/RecapCard"

type RecapStateProps = {
  isPending: boolean
  /** The API's reason; undefined when it gave none. */
  code: string | undefined
  onRetry: () => void
  onClose: () => void
}

const logo = (
  <LogoMark
    isOnHero
    className="size-[min(16rem,34dvh)]"
  />
)

/** The one card shown while a recap loads, or when it can't be opened: why, and the way on. */
export function RecapState({ isPending, code, onRetry, onClose }: RecapStateProps) {
  return isPending ? (
    <div
      aria-busy
      aria-label="Načítám přehled"
      className="flex flex-1 flex-col justify-end gap-3 p-5"
    >
      <Skeleton className="h-10 w-3/4 bg-hero-pattern" />
      <Skeleton className="h-6 bg-hero-pattern" />
    </div>
  ) : code === "RECAP_NOT_FOUND" ? (
    <RecapCard
      visual={logo}
      title="Tenhle přehled neexistuje"
      line="Vyber si ze seznamu některý z měsíců, které už skončily."
      actions={
        <Button
          size="lg"
          className="h-12 text-base"
          onClick={onClose}
        >
          Zobrazit měsíce
        </Button>
      }
    />
  ) : (
    <RecapCard
      visual={logo}
      title="Přehled se nepodařilo načíst"
      line="Zkus to za chvíli znovu."
      actions={
        <Button
          size="lg"
          className="h-12 text-base"
          onClick={onRetry}
        >
          Zkusit znovu
        </Button>
      }
    />
  )
}
