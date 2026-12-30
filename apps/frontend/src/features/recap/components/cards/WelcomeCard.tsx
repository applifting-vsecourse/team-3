import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCircles } from "@/features/recap/components/RecapCircles"

/** Signed up during the month and nowhere yet: a welcome, not a joke about the couch. */
export function WelcomeCard() {
  return (
    <RecapCard
      visual={<RecapCircles dots={[]} />}
      title="Vítej! Tvůj první měsíc v kostce teprve vzniká."
      line="Stačí jedna akce a příště tu bude tvůj příběh. Tady je, co se děje v okolí."
    />
  )
}
