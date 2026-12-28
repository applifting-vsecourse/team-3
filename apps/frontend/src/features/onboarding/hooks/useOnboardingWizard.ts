import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react"

import type { Activity } from "@/lib/catalog/catalogSchemas"

import { photoFlight, type PhotoFlight } from "@/features/onboarding/components/SelectionFlight"
import {
  fillsSelection,
  INTEREST_GOAL,
  moveOnboarding,
  reviewOnboarding,
  startOnboarding,
  withPartnerChoice,
  type OnboardingPreferences,
} from "@/features/onboarding/lib/onboardingFlow"

import { useFinishOnboarding, type OnFinishOnboarding } from "./useFinishOnboarding"
import { useOnboardingCatalog } from "./useOnboardingCatalog"

/**
 * The wizard's state: the steps and overlays (`flow`), the catalogs, leaving it (`finish`) and
 * where the focus returns when an overlay closes.
 */
export function useOnboardingWizard(viewerId: string, onFinish: OnFinishOnboarding) {
  const [flow, dispatch] = useReducer(moveOnboarding, undefined, startOnboarding)
  const [flight, setFlight] = useState<PhotoFlight>()
  const [isSavingPlace, setIsSavingPlace] = useState(false)
  /** Null until the switch is touched: then the profile's value stands and isn't sent. */
  const [isPartnerVisibleChoice, setIsPartnerVisibleChoice] = useState<boolean | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const dialogContent = useRef<HTMLDivElement>(null)
  const restore = useRef<HTMLElement | null>(null)
  const catalog = useOnboardingCatalog(viewerId, flow)
  const { picked } = catalog
  const finish = useFinishOnboarding(onFinish)

  useLayoutEffect(() => {
    if (content.current) content.current.scrollTop = 0
  }, [flow.stage])

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [flow.stage])

  function preferences(): OnboardingPreferences | undefined {
    if (!reviewOnboarding(flow) || !flow.locality || picked.length !== flow.interestIds.length) {
      return
    }
    return withPartnerChoice(
      { homeLocalityId: flow.locality.id, interestIds: flow.interestIds },
      isPartnerVisibleChoice,
    )
  }

  function chooseInterest(activity: Activity, target?: HTMLButtonElement) {
    if (finish.isPending || flow.overlay) return
    const index = flow.interestIds.length
    if (!flow.interestIds.includes(activity.id) && index < INTEREST_GOAL && target) {
      if (fillsSelection(flow, activity.id)) {
        // The third pick opens the confirmation; focus returns to the card when it closes.
        restore.current = target
        setFlight(undefined)
      } else {
        const slot =
          dialogContent.current?.querySelector<HTMLElement>(`[data-interest-slot="${index}"]`) ??
          null
        setFlight(photoFlight(activity.id, activity.slug, target, slot))
      }
    }
    dispatch({ type: "toggle", interestId: activity.id })
  }

  function showExit(target?: HTMLElement) {
    if (finish.isPending || isSavingPlace || flow.overlay) return
    restore.current =
      target ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    finish.reset()
    setFlight(undefined)
    dispatch({ type: "exit" })
  }

  function goBack() {
    finish.reset()
    setFlight(undefined)
    dispatch({ type: "back" })
  }

  function dismissOverlay() {
    finish.reset()
    dispatch({ type: "dismiss" })
  }

  function restoreFocus() {
    const previous = restore.current
    restore.current = null
    if (previous?.isConnected) {
      previous.focus({ preventScroll: true })
    } else if (!dialogContent.current?.contains(document.activeElement)) {
      heading.current?.focus({ preventScroll: true })
    }
  }

  /** The confirmation gives the focus back to where it was opened from. */
  function review() {
    restore.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dispatch({ type: "review" })
  }

  function openProfile() {
    finish.reset()
    restore.current = null
    dispatch({ type: "profile" })
  }

  return {
    flow,
    dispatch,
    finish,
    catalog,
    partnerChoice: { value: isPartnerVisibleChoice, onChange: setIsPartnerVisibleChoice },
    savingPlace: { isSaving: isSavingPlace, onChange: setIsSavingPlace },
    flight: { current: flight, onEnd: () => setFlight(undefined) },
    refs: { heading, content, dialogContent },
    preferences,
    chooseInterest,
    showExit,
    goBack,
    dismissOverlay,
    restoreFocus,
    review,
    openProfile,
  }
}

export type OnboardingWizardState = ReturnType<typeof useOnboardingWizard>
