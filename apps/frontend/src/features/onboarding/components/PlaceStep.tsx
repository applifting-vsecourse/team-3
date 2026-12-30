import { getRememberedLocality } from "@/lib/catalog/rememberedLocality"

import type { OnboardingWizardState } from "@/features/onboarding/hooks/useOnboardingWizard"
import { rememberedCatalogLocality } from "@/features/onboarding/lib/localityChoices"

import { CatalogNotice } from "./CatalogNotice"
import { LocalityPicker } from "./LocalityPicker"
import { OnboardingArtwork } from "./OnboardingArtwork"

export function PlaceStep({ wizard }: { wizard: OnboardingWizardState }) {
  const { flow, dispatch, finish, savingPlace } = wizard
  const { localities, estimate } = wizard.catalog
  return (
    <>
      {localities.data?.length ? (
        <LocalityPicker
          localities={localities.data}
          // the pick of this browser before the sign-up beats a guess (QA-A238)
          confirmed={
            flow.locality ?? rememberedCatalogLocality(localities.data, getRememberedLocality())
          }
          suggested={estimate.data?.locality}
          isDisabled={finish.isPending}
          onPendingChange={savingPlace.onChange}
          onPick={(locality) => dispatch({ type: "pick-place", locality })}
        />
      ) : (
        <CatalogNotice
          isPending={localities.isPending}
          label="místa"
          onRetry={() => void localities.refetch()}
        />
      )}
      <OnboardingArtwork
        interests={[]}
        locality={null}
        isMinor
      />
    </>
  )
}
