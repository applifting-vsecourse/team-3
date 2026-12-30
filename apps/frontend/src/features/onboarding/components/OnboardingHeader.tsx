import { ArrowLeft } from "lucide-react"

import { Logo } from "@/components/Logo/Logo"
import { Button } from "@/components/ui/button"

import type { OnboardingWizardState } from "@/features/onboarding/hooks/useOnboardingWizard"

import { OnboardingProgress } from "./OnboardingProgress"

export function OnboardingHeader({ wizard }: { wizard: OnboardingWizardState }) {
  const { flow, finish, savingPlace, goBack, showExit } = wizard
  return (
    <header className="flex shrink-0 items-center gap-2 border-b border-hero-pattern bg-hero px-3 py-2 text-on-hero sm:px-5">
      {flow.stage === "interests" ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Zpět k místu"
          onClick={goBack}
          className="size-11 text-on-hero hover:bg-hero-pattern hover:text-on-hero focus-visible:ring-on-hero"
        >
          <ArrowLeft aria-hidden />
        </Button>
      ) : null}
      <Logo isOnHero />
      <OnboardingProgress stage={flow.stage} />
      <Button
        type="button"
        variant="ghost"
        disabled={finish.isPending || savingPlace.isSaving}
        onClick={(event) => showExit(event.currentTarget)}
        className="min-h-11 px-2 text-on-hero hover:bg-hero-pattern hover:text-on-hero focus-visible:ring-on-hero"
      >
        Teď ne
      </Button>
    </header>
  )
}
