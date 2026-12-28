import type { ReactNode } from "react"

import type { Locality } from "@/lib/catalog/catalogSchemas"

import type { OnboardingWizardState } from "@/features/onboarding/hooks/useOnboardingWizard"

import { CatalogNotice } from "./CatalogNotice"
import { InterestPicker } from "./InterestPicker"

type InterestStepProps = {
  wizard: OnboardingWizardState
  renderEventPreview?: (locality: Locality, categoryId: string) => ReactNode
}

export function InterestStep({ wizard, renderEventPreview }: InterestStepProps) {
  const { flow, dispatch, finish, chooseInterest } = wizard
  const { activities, categories } = wizard.catalog
  return categories.length ? (
    <InterestPicker
      categories={categories}
      categoryId={flow.categoryId}
      selected={flow.interestIds}
      isDisabled={finish.isPending}
      onBrowse={(categoryId) => dispatch({ type: "browse", categoryId })}
      onToggle={chooseInterest}
      renderEventPreview={(categoryId) =>
        flow.locality && renderEventPreview?.(flow.locality, categoryId)
      }
    />
  ) : (
    <CatalogNotice
      isPending={activities.isPending}
      label="aktivity"
      onRetry={() => void activities.refetch()}
    />
  )
}
