import { cn } from "@/lib/utils"

import type { OnboardingFlow } from "@/features/onboarding/lib/onboardingFlow"

export function OnboardingProgress({ stage }: { stage: OnboardingFlow["stage"] }) {
  const position = stage === "locality" ? 1 : 2
  return (
    <div className="ml-auto flex min-w-0 items-center gap-2">
      <span
        aria-hidden
        className="hidden gap-1 sm:flex"
      >
        {[1, 2].map((step) => (
          <span
            key={step}
            className={cn(
              "h-1 w-5 rounded-full",
              step <= position ? "bg-primary" : "bg-on-hero/35",
            )}
          />
        ))}
      </span>
      <span className="text-right text-xs text-on-hero sm:text-sm">
        {stage === "profile" ? "Volitelný profil" : `Krok ${position} ze 2`}
      </span>
    </div>
  )
}
