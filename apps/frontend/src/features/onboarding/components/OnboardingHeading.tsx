import type { RefObject } from "react"
import { MapPin } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DialogDescription, DialogTitle } from "@/components/ui/dialog"

import type { OnboardingWizardState } from "@/features/onboarding/hooks/useOnboardingWizard"

const STAGE_COPY = {
  locality: {
    title: "Kde se potkáme?",
    hint: "Vyber místo, odkud chceš hledat akce.",
  },
  interests: {
    title: "Co tě baví?",
    hint: "Vyber jednu až tři aktivity, na které máš chuť.",
  },
  profile: {
    title: "Představ se partě",
    hint: "Přidej svoji fotku, uprav přezdívku nebo napiš pár vět o sobě. K profilu se můžeš kdykoli vrátit.",
  },
}

type OnboardingHeadingProps = {
  wizard: OnboardingWizardState
  /** Each step moves the focus here. */
  headingRef: RefObject<HTMLHeadingElement | null>
}

/** What the step asks, and the picked place as the way back to it. */
export function OnboardingHeading({ wizard, headingRef }: OnboardingHeadingProps) {
  const { flow, finish, goBack } = wizard
  const { title, hint } = STAGE_COPY[flow.stage]
  return (
    <div className="space-y-2">
      <DialogTitle
        asChild
        className="type-title text-balance focus:outline-none"
      >
        <h1
          ref={headingRef}
          tabIndex={-1}
        >
          {title}
        </h1>
      </DialogTitle>
      <DialogDescription className="max-w-xl text-sm text-muted-foreground sm:text-base">
        {hint}
      </DialogDescription>
      {flow.locality && flow.stage === "interests" ? (
        <Button
          type="button"
          variant="outline"
          disabled={finish.isPending}
          onClick={goBack}
          className="min-h-11 rounded-full bg-card"
        >
          <MapPin aria-hidden /> {flow.locality.name}
        </Button>
      ) : null}
    </div>
  )
}
