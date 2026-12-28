import type { ReactNode } from "react"

import type { OnboardingWizardState } from "@/features/onboarding/hooks/useOnboardingWizard"
import type { OnboardingProfileContext } from "@/features/onboarding/lib/onboardingProfileContext"

type ProfileStepProps = {
  wizard: OnboardingWizardState
  render: (context: OnboardingProfileContext) => ReactNode
}

/** The optional profile, drawn by the route: the editor belongs to the profile feature. */
export function ProfileStep({ wizard, render }: ProfileStepProps) {
  const { flow, finish, partnerChoice, preferences, goBack } = wizard
  const { categories, localities } = wizard.catalog
  if (!flow.locality || !localities.data) return null
  return render({
    locality: flow.locality,
    interestIds: flow.interestIds,
    categories,
    localities: localities.data,
    onBack: goBack,
    onSkip: () => finish.submitProfile(preferences()),
    onSave: finish.submitProfile,
    isPartnerVisibleChoice: partnerChoice.value,
  })
}
