import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCircles } from "@/features/recap/components/RecapCircles"
import { recapTitle } from "@/features/recap/lib/recapCopy"

/** The cover: which month it is, over the photo of what I did most. */
export function IntroCard({ recap }: { recap: Recap }) {
  return (
    <RecapCard
      photoSlug={recap.topActivity?.activity.slug}
      visual={recap.topActivity ? undefined : <RecapCircles dots={[]} />}
      title={recapTitle(recap.period)}
      line="Pár karet o tom, jaký byl, a pak zase ven."
    />
  )
}
