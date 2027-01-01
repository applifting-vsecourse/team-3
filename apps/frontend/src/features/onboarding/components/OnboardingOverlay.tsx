import type { OnboardingWizardState } from "@/features/onboarding/hooks/useOnboardingWizard"

import { OnboardingDecision } from "./OnboardingDecision"
import { OnboardingExit } from "./OnboardingExit"

type OnboardingOverlayProps = {
  wizard: OnboardingWizardState
  /** The profile's „Ukazovat mě v Najdi parťáka“ until the switch is touched. */
  isPartnerVisible: boolean
}

/** Over the wizard: the confirmation of the picks, or „Odejít z průvodce?“. */
export function OnboardingOverlay({ wizard, isPartnerVisible }: OnboardingOverlayProps) {
  const { flow, finish, partnerChoice, preferences } = wizard
  const { picked } = wizard.catalog
  return flow.overlay === "decision" && flow.locality ? (
    <OnboardingDecision
      interests={picked}
      locality={flow.locality}
      isSaving={finish.isPending}
      error={finish.errorMessage}
      onSave={() => finish.submit(preferences())}
      onProfile={wizard.openProfile}
      onSaveForPartners={() => finish.submit(preferences(), "partners")}
      partnerVisibility={{
        isOn: partnerChoice.value ?? isPartnerVisible,
        onChange: partnerChoice.onChange,
      }}
      onClose={wizard.dismissOverlay}
      onRestoreFocus={wizard.restoreFocus}
    />
  ) : flow.overlay === "exit" ? (
    <OnboardingExit
      isSaving={finish.isPending}
      error={finish.exitError}
      onStay={wizard.dismissOverlay}
      onLeave={() => finish.submit(null)}
      onRestoreFocus={wizard.restoreFocus}
    />
  ) : null
}
