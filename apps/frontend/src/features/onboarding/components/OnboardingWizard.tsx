import type { ReactNode } from "react"

import { Dialog, DialogContent } from "@/components/ui/dialog"
import type { Locality } from "@/lib/catalog/catalogSchemas"
import { cn } from "@/lib/utils"

import type { OnFinishOnboarding } from "@/features/onboarding/hooks/useFinishOnboarding"
import { useOnboardingWizard } from "@/features/onboarding/hooks/useOnboardingWizard"
import type { OnboardingProfileContext } from "@/features/onboarding/lib/onboardingProfileContext"

import { InterestStep } from "./InterestStep"
import { InterestTray } from "./InterestTray"
import { OnboardingArtwork } from "./OnboardingArtwork"
import { OnboardingHeader } from "./OnboardingHeader"
import { OnboardingHeading } from "./OnboardingHeading"
import { OnboardingOverlay } from "./OnboardingOverlay"
import { PlaceStep } from "./PlaceStep"
import { ProfileStep } from "./ProfileStep"
import { SelectionFlight } from "./SelectionFlight"

import "./onboarding-motion.css"

type OnboardingWizardProps = {
  viewerId: string
  renderProfile: (context: OnboardingProfileContext) => ReactNode
  /**
   * The profile's „Ukazovat mě v Najdi parťáka“, once the route has it; on until then, as for
   * every new account (PO 29. 11.).
   */
  isPartnerVisible?: boolean
  renderEventPreview?: (locality: Locality, categoryId: string) => ReactNode
  onFinish: OnFinishOnboarding
}

export function OnboardingWizard({
  viewerId,
  isPartnerVisible = true,
  onFinish,
  renderEventPreview,
  renderProfile,
}: OnboardingWizardProps) {
  const wizard = useOnboardingWizard(viewerId, onFinish)
  const { flow, dispatch, finish } = wizard
  const { heading, content, dialogContent } = wizard.refs
  const { activeCategory, picked } = wizard.catalog
  const isPlaceStep = flow.stage === "locality"
  const isInterestStep = flow.stage === "interests"

  return (
    <>
      <Dialog open>
        <DialogContent
          shape="free"
          ref={dialogContent}
          showCloseButton={false}
          overlayClassName="hh-wizard-overlay"
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            heading.current?.focus({ preventScroll: true })
          }}
          onPointerDownOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            event.preventDefault()
            wizard.showExit()
          }}
          className={cn(
            "flex h-dvh min-h-0 max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 bg-background p-0 motion-reduce:animate-none sm:w-[calc(100%-2rem)] sm:max-w-6xl sm:rounded-2xl sm:border sm:border-card-border",
            isPlaceStep
              ? "sm:h-[min(630px,calc(100dvh-2rem))]"
              : "sm:h-[min(820px,calc(100dvh-2rem))]",
          )}
        >
          <OnboardingHeader wizard={wizard} />

          <div className="flex min-h-0 flex-1">
            <aside className="hidden min-h-0 w-[27%] shrink-0 flex-col border-r border-hero-pattern bg-hero px-2 py-4 md:flex">
              <OnboardingArtwork
                key={flow.stage}
                category={activeCategory}
                interests={picked}
                locality={flow.locality}
              />
            </aside>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <div
                ref={content}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-7 sm:py-7"
              >
                <div
                  key={flow.stage}
                  className="hh-wizard-stage mx-auto max-w-4xl space-y-5"
                >
                  <OnboardingHeading
                    wizard={wizard}
                    headingRef={heading}
                  />
                  {isPlaceStep ? (
                    <PlaceStep wizard={wizard} />
                  ) : isInterestStep ? (
                    <InterestStep
                      wizard={wizard}
                      renderEventPreview={renderEventPreview}
                    />
                  ) : (
                    <ProfileStep
                      wizard={wizard}
                      render={renderProfile}
                    />
                  )}
                </div>
              </div>
              {isInterestStep ? (
                <InterestTray
                  interests={picked}
                  isDisabled={finish.isPending}
                  onRemove={(interestId) => dispatch({ type: "toggle", interestId })}
                  onReview={wizard.review}
                />
              ) : null}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <OnboardingOverlay
        wizard={wizard}
        isPartnerVisible={isPartnerVisible}
      />
      <SelectionFlight
        flight={wizard.flight.current}
        onEnd={wizard.flight.onEnd}
      />
    </>
  )
}
