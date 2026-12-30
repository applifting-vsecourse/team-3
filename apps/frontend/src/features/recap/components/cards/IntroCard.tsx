import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCircles } from "@/features/recap/components/RecapCircles"
import { recapTitle } from "@/features/recap/lib/recapCopy"

/** The cover: whose month it is and how to go on. */
export function IntroCard({ recap, viewerName }: { recap: Recap; viewerName: string }) {
  return (
    <RecapCard
      photoSlug={recap.topActivity?.activity.slug}
      visual={recap.topActivity ? undefined : <RecapCircles dots={[]} />}
      title={recapTitle(recap.period)}
      line={`${viewerName} · ťukni a jedeme.`}
    />
  )
}
