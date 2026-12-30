import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { createFileRoute, redirect } from "@tanstack/react-router"
import { z } from "zod"

import { ROUTES } from "@/app/routes"
import { Seo } from "@/components/Seo"
import { authKeys } from "@/lib/auth-keys"
import { defaultLocalityQueryOptions } from "@/lib/catalog/defaultLocality"
import { forgetLocality } from "@/lib/catalog/rememberedLocality"

import {
  authSessionQueryOptions,
  needsOnboarding,
  type Session,
} from "@/features/auth/api/authSessionQueryOptions"
import { useSession } from "@/features/auth/hooks/useSession"
import { safeRedirect } from "@/features/auth/lib/redirect"
import { eventKeys } from "@/features/events/api/eventsQueryOptions"
import { OnboardingEventPreview } from "@/features/events/components/home/OnboardingEventPreview"
import { useOnboardingInvite } from "@/features/invites/hooks/useOnboardingInvite"
import { OnboardingBioSuggestion } from "@/features/onboarding/components/OnboardingBioSuggestion"
import { OnboardingWizard } from "@/features/onboarding/components/OnboardingWizard"
import type {
  OnboardingNext,
  OnboardingResult,
} from "@/features/onboarding/hooks/useFinishOnboarding"
import { withPartnerChoice } from "@/features/onboarding/lib/onboardingFlow"
import { profileKeys, profileQueryOptions } from "@/features/profile/api/profileQueryOptions"
import { profileUpload } from "@/features/profile/api/profileUpload"
import { ProfileEditor } from "@/features/profile/components/ProfileEditor"
import type { ProfileDraft } from "@/features/profile/lib/profileDraft"

export const Route = createFileRoute("/_ProtectedPages/vitej")({
  validateSearch: z.object({ from: z.string().optional().catch(undefined) }),
  beforeLoad: async ({ context, search }) => {
    const session = await context.queryClient.ensureQueryData(authSessionQueryOptions())
    if (!session) {
      throw redirect({
        to: ROUTES.login,
        search: { from: safeRedirect(search.from, ROUTES.events) },
      })
    }
    if (!needsOnboarding(session.user)) {
      throw redirect({ href: safeRedirect(search.from, ROUTES.events), replace: true })
    }
  },
  component: OnboardingPage,
})

function OnboardingPage() {
  const { user } = useSession()
  const { from } = Route.useSearch()
  const { queryClient } = Route.useRouteContext()
  const navigate = Route.useNavigate()
  const [draft, setDraft] = useState<{ viewerId: string; profile: ProfileDraft }>()
  // #406: „{jméno} tě sem zve“ once the wizard is saved, only with a valid invite
  const invite = useOnboardingInvite(user?.id ?? "", from)
  // the wizard's „Ukazovat mě v Najdi parťáka“ starts from the profile (PO 29. 11.)
  const ownProfile = useQuery({ ...profileQueryOptions(user?.id ?? ""), enabled: Boolean(user) })
  if (!user) return null
  const viewerId = user.id

  const finish = async (
    { onboardingCompletedAt, localitySlug, hasInterests, nickname }: OnboardingResult,
    hasSubmittedPreferences: boolean,
    next: OnboardingNext,
  ) => {
    await invite.offer()
    const current = queryClient.getQueryData<Session>(authKeys.session())
    if (current?.user.id !== viewerId) return
    queryClient.setQueryData<Session>(authKeys.session(), () => ({
      user: { ...current.user, nickname: nickname ?? current.user.nickname, onboardingCompletedAt },
    }))
    void queryClient.invalidateQueries({ queryKey: defaultLocalityQueryOptions(viewerId).queryKey })
    void queryClient.invalidateQueries({ queryKey: profileKeys.self(viewerId) })
    void queryClient.invalidateQueries({ queryKey: eventKeys.lists() })
    // the home just picked beats a pick made here before signing up (QA-A236)
    if (hasSubmittedPreferences && localitySlug) forgetLocality()

    // came for something waiting (a group's invite, an event, a group): back to it, the invite
    // is accepted there (QA-A185). Any other page is only the fallback, and the explicit choice
    // of Najdi parťáka wins over the rest (QA-A420); a friend's invite was answered above (QA-A421)
    const target = safeRedirect(from, "")
    // a group's invite is accepted only on its page: it wins even over Najdi parťáka, or the
    // newcomer never gets into the group (review #700)
    const isGroupInvite = /^\/pozvanka-do-skupiny\/[^/?#]+/.test(target)
    if (isGroupInvite || (next !== "partners" && isWaitingTarget(target))) {
      await navigate({ href: target, replace: true })
    } else if (hasSubmittedPreferences && next === "partners") {
      // „Nebo se podívej, kdo z okolí má stejné koníčky“ (#84)
      await navigate({ to: ROUTES.partners, replace: true })
    } else if (hasSubmittedPreferences && localitySlug && hasInterests) {
      await navigate({
        to: ROUTES.events,
        search: { lokalita: localitySlug, vyber: "podle-zajmu" },
        replace: true,
      })
    } else {
      await navigate({ href: safeRedirect(from, ROUTES.events), replace: true })
    }
  }

  return (
    <>
      {/* its own title, so a screen reader hears where it landed after signing up (QA-A190) */}
      <Seo title="Vítej" />
      <OnboardingWizard
        key={viewerId}
        viewerId={viewerId}
        isPartnerVisible={ownProfile.data?.partnerDiscoverable}
        renderEventPreview={(locality, categoryId) => (
          <OnboardingEventPreview
            key={categoryId}
            locality={locality}
            categoryId={categoryId}
          />
        )}
        renderProfile={({
          locality,
          interestIds,
          categories,
          localities,
          onBack,
          onSkip,
          onSave,
          isPartnerVisibleChoice,
        }) => (
          <ProfileEditor
            // #346: the nickname from sign-up, or the first name from Google, ready to change
            initial={{ nickname: user.nickname, bio: "", homeLocalityId: locality.id, interestIds }}
            draft={draft?.viewerId === viewerId ? draft.profile : undefined}
            categories={categories}
            localities={localities}
            onboarding={{
              // the wizard takes one to three (#296)
              minimumInterests: 1,
              onBack: (profile) => {
                setDraft({ viewerId, profile })
                onBack()
              },
              onSkip,
              renderBioSuggestion: (editor) => <OnboardingBioSuggestion {...editor} />,
            }}
            onSave={async (values, photo) => {
              // A nickname carried over from sign-up should only be saved if the owner edited it.
              const { nickname, ...preferences } = values
              const payload =
                nickname === user.nickname ? preferences : { ...preferences, nickname }
              // the decision's „Ukazovat mě v Najdi parťáka“, only when it was touched (PO 29. 11.)
              await onSave(profileUpload(withPartnerChoice(payload, isPartnerVisibleChoice), photo))
            }}
          />
        )}
        onFinish={finish}
      />
      {invite.step}
    </>
  )
}

/** A page where something waits for the newcomer: a group's invite, an event or a group. */
const isWaitingTarget = (target: string): boolean => {
  const pathname = target.split(/[?#]/)[0] ?? ""
  return (
    /^\/pozvanka-do-skupiny\/[^/]+\/?$/.test(pathname) ||
    /^\/akce\/(?!nova\/?$)[^/]+\/?$/.test(pathname) ||
    /^\/skupiny\/(?!nova\/?$)[^/]+\/?$/.test(pathname)
  )
}
