import { LogoMark } from "@/components/Logo/Logo"
import { Button } from "@/components/ui/button"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { introSentence, periodInSentence } from "@/features/recap/lib/recapCopy"
import { introActivity } from "@/features/recap/lib/recapScene"

/** The cover: whose month it is and what it held, over a photo of it. */
export function IntroCard({ recap, onStart }: { recap: Recap; onStart: () => void }) {
  const hasPhoto = introActivity(recap) !== null
  return (
    <RecapCard
      isCover
      isOnPhoto={hasPhoto}
      visual={
        hasPhoto ? null : (
          <LogoMark
            isOnHero
            className="size-[min(18rem,40dvh)]"
          />
        )
      }
      title={
        <>
          {/* a row each, with room for the „j“ over the lime; the spaces are for its name */}
          <span className="block">Tvůj</span>{" "}
          <span className="my-2 block w-fit rounded-lg bg-primary px-2 pb-1 text-primary-foreground">
            {periodInSentence(recap.period)}
          </span>{" "}
          <span className="block">v kostce</span>
        </>
      }
      line={introSentence(recap)}
      actions={
        <Button
          size="lg"
          className="h-12 text-base"
          onClick={onStart}
        >
          Začít
        </Button>
      }
    />
  )
}
