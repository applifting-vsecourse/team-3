import { useQuery } from "@tanstack/react-query"
import { createFileRoute, redirect } from "@tanstack/react-router"
import { z } from "zod"

import { ROUTES } from "@/app/routes"
import { authKeys } from "@/lib/auth-keys"
import { defaultLocalityQueryOptions } from "@/lib/catalog/defaultLocality"

import {
  authSessionQueryOptions,
  needsOnboarding,
  type Session,
} from "@/features/auth/api/authSessionQueryOptions"
import { useSession } from "@/features/auth/hooks/useSession"
import { safeRedirect } from "@/features/auth/lib/redirect"
import { eventKeys } from "@/features/events/api/eventsQueryOptions"
import { OnboardingEventPreview } from "@/features/events/components/OnboardingEventPreview"
import { useOnboardingInvite } from "@/features/invites/hooks/useOnboardingInvite"
import {
  OnboardingWizard,
  type OnboardingNext,
  type OnboardingResult,
} from "@/features/onboarding/components/OnboardingWizard"
import { profileKeys, profileQueryOptions } from "@/features/profile/api/profileQueryOptions"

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
  // #406: „{jméno} tě sem zve“ once the wizard is saved, only with a valid invite
  const invite = useOnboardingInvite(user?.id ?? "", from)
  // the wizard's „Ukazovat mě v Najdi parťáka“ starts from the profile (PO 29. 11.)
  const profile = useQuery({ ...profileQueryOptions(user?.id ?? ""), enabled: Boolean(user) })
  if (!user) return null
  const viewerId = user.id

  const finish = async (
    { onboardingCompletedAt, localitySlug, hasInterests }: OnboardingResult,
    hasSubmittedPreferences: boolean,
    next: OnboardingNext,
  ) => {
    await invite.offer()
    const current = queryClient.getQueryData<Session>(authKeys.session())
    if (current?.user.id !== viewerId) return
    queryClient.setQueryData<Session>(authKeys.session(), () => ({
      user: { ...current.user, onboardingCompletedAt },
    }))
    void queryClient.invalidateQueries({ queryKey: defaultLocalityQueryOptions(viewerId).queryKey })
    void queryClient.invalidateQueries({ queryKey: profileKeys.self(viewerId) })
    void queryClient.invalidateQueries({ queryKey: eventKeys.lists() })

    if (hasSubmittedPreferences && next === "partners") {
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
      <OnboardingWizard
        key={viewerId}
        viewerId={viewerId}
        isPartnerVisible={profile.data?.partnerDiscoverable}
        renderEventPreview={(locality, categoryId) => (
          <OnboardingEventPreview
            key={categoryId}
            locality={locality}
            categoryId={categoryId}
          />
        )}
        onFinish={finish}
      />
      {invite.step}
    </>
  )
}
