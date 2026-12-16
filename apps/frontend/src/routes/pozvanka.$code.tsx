import { createFileRoute, redirect, useRouter } from "@tanstack/react-router"

import { AppHeader } from "@/app/AppHeader"
import { ROUTES } from "@/app/routes"
import { Seo } from "@/components/Seo"

import {
  authSessionQueryOptions,
  needsOnboarding,
} from "@/features/auth/api/authSessionQueryOptions"
import { useSession } from "@/features/auth/hooks/useSession"
import { UpcomingEvents } from "@/features/events/components/home/UpcomingEvents"
import { inviterQueryOptions } from "@/features/invites/api/invitesQueryOptions"
import { InviteInvalid } from "@/features/invites/components/InviteInvalid"
import { InviteLookupFailed } from "@/features/invites/components/InviteLookupFailed"
import { invitePath, isInviteCode, rememberInvite } from "@/features/invites/lib/invite"

/**
 * A friend's invite link (#406, #554). The link people share, so it stays — and the one link
 * previews know (#475, #478): nginx sends crawlers of `/pozvanka/{kód}` to the backend's OG
 * page (`GET /api/invites/:code/preview`), people get this route. A visitor lands on the inviter's
 * profile (PO 29. 11.), with the code in `?pozvanka=`
 * for the blurred „Kam jde“ and its way to the sign-up, and remembered in this browser.
 * A new account still in the onboarding gets its invite step; anyone else signed in lands on
 * the inviter's profile with the ordinary „Přidat do přátel“, the inviter on Můj profil.
 *
 * A code that leads to no one (malformed, replaced by „Vytvořit nový odkaz“, a blocked or
 * deleted inviter) stays here and says so, with the ways on. When the lookup itself fails
 * (offline, too many lookups), a visitor goes on to the sign-up with the code as before, where
 * the banner simply doesn't show; a signed-in user stays here with „Zkusit znovu“ (QA-A217).
 */
export const Route = createFileRoute("/pozvanka/$code")({
  beforeLoad: async ({ context, params, location }) => {
    const { code } = params
    const isWellFormed = isInviteCode(code)
    const from = isWellFormed ? invitePath(code) : undefined
    const session = await context.queryClient.ensureQueryData(authSessionQueryOptions())
    if (session && needsOnboarding(session.user)) {
      throw redirect({ to: ROUTES.onboarding, search: { from }, replace: true })
    }
    // null: no such invite; undefined: the lookup failed, so we don't know
    const inviter = isWellFormed
      ? await context.queryClient.ensureQueryData(inviterQueryOptions(code)).catch(() => undefined)
      : null
    if (inviter === null) return { hasLookupFailed: false }
    if (!session) {
      // only a visitor: a signed-in passer-by would leave it for the next person here
      rememberInvite(code)
      // an expired verification link comes through here: its dialog goes along (#155)
      if (inviter) {
        throw redirect({
          to: ROUTES.userProfile,
          params: { userId: inviter.id },
          search: { pozvanka: code },
          state: location.state,
          replace: true,
        })
      }
      throw redirect({ to: ROUTES.signup, search: { from }, state: location.state, replace: true })
    }
    if (!inviter) return { hasLookupFailed: true }
    if (inviter.id === session.user.id) throw redirect({ to: ROUTES.profile, replace: true })
    throw redirect({ to: ROUTES.userProfile, params: { userId: inviter.id }, replace: true })
  },
  component: InvalidInvitePage,
})

function InvalidInvitePage() {
  const { user, isPending } = useSession()
  const { hasLookupFailed } = Route.useRouteContext()
  const router = useRouter()
  if (hasLookupFailed) {
    return (
      <>
        <Seo title="Pozvánku se nepodařilo načíst" />
        <AppHeader />
        <InviteLookupFailed onRetry={() => void router.invalidate()} />
      </>
    )
  }
  return (
    <>
      <Seo title="Pozvánka už neplatí" />
      <AppHeader />
      <InviteInvalid
        // nothing about signing up until the session is known
        isVisitor={isPending ? undefined : !user}
        more={<UpcomingEvents layout="grid" />}
      />
    </>
  )
}
