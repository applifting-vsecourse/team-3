import { useEffect, useRef } from "react"
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { AppHeader } from "@/app/AppHeader"
import { ROUTES } from "@/app/routes"
import { Seo } from "@/components/Seo"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { apiErrorCode } from "@/lib/api-client"
import { PAGE } from "@/lib/pageLayout"

import {
  authSessionQueryOptions,
  needsOnboarding,
} from "@/features/auth/api/authSessionQueryOptions"
import { useSession } from "@/features/auth/hooks/useSession"
import { groupInviteLookupQueryOptions } from "@/features/groups/api/groupInviteQueryOptions"
import { useAcceptGroupInvite } from "@/features/groups/hooks/useGroupInvite"
import {
  GROUP_INVITE_INVALID,
  groupInvitePath,
  isInviteInvalidAtOnce,
} from "@/features/groups/lib/groupInvite"
import { InviteInvalid } from "@/features/invites/components/InviteInvalid"

/**
 * Pozvánka do skupiny odkazem (#352): the link an admin shares or sends by e-mail.
 *
 * - A visitor lands on the group's page with the code (`?pozvanka=`): it says they're invited and
 *   „Přidat se do skupiny“ leads through signing in or up back here (#37).
 * - Signed in, coming here is the yes (AC: „je po přihlášení rovnou členem“): they join at once,
 *   also a closed group, and land on the group's page. A waiting request is approved.
 * - A new account finishes the onboarding first and comes back here.
 * - A code that leads nowhere (replaced, revoked, expired, a deactivated group) says so; a member
 *   it already let in opening it again lands on their group instead.
 */
export const Route = createFileRoute("/pozvanka-do-skupiny/$code")({
  beforeLoad: async ({ context, params, location }) => {
    const from = groupInvitePath(params.code)
    const session = await context.queryClient.ensureQueryData(authSessionQueryOptions())
    if (session && needsOnboarding(session.user)) {
      throw redirect({ to: ROUTES.onboarding, search: { from }, replace: true })
    }
    // null: no such invite; undefined: the lookup failed, so we don't know
    const invite = await context.queryClient
      .ensureQueryData(groupInviteLookupQueryOptions(params.code))
      .catch(() => undefined)
    if (isInviteInvalidAtOnce(invite, Boolean(session))) return { isInvalid: true }
    if (!session) {
      // an expired verification link comes through here: its dialog goes along (#155)
      if (invite) {
        throw redirect({
          to: ROUTES.groupDetail,
          params: { groupId: invite.groupId },
          search: { pozvanka: params.code },
          state: location.state,
          replace: true,
        })
      }
      throw redirect({ to: ROUTES.login, search: { from }, state: location.state, replace: true })
    }
    return { isInvalid: false }
  },
  component: GroupInvitePage,
})

function GroupInvitePage() {
  const { isInvalid } = Route.useRouteContext()
  const { code } = Route.useParams()
  return isInvalid ? <InvalidGroupInvite /> : <AcceptGroupInvite code={code} />
}

/** Signed in: joins once on arrival, then on to the group's page. */
function AcceptGroupInvite({ code }: { code: string }) {
  const accept = useAcceptGroupInvite(code)
  const navigate = useNavigate()
  const hasStarted = useRef(false)

  const join = () =>
    accept.mutate(undefined, {
      onSuccess: ({ groupId }) => {
        toast.success("Jsi členem skupiny.")
        void navigate({ to: ROUTES.groupDetail, params: { groupId }, replace: true })
      },
    })

  useEffect(() => {
    // once: StrictMode runs effects twice in development
    if (hasStarted.current) return
    hasStarted.current = true
    join()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on arrival only
  }, [])

  const errorCode = apiErrorCode(accept.error)
  if (errorCode === "GROUP_INVITE_NOT_FOUND") return <InvalidGroupInvite />

  return (
    <>
      <Seo title="Pozvánka do skupiny" />
      <AppHeader />
      <main className={PAGE}>
        {accept.isError ? (
          <Alert variant="destructive">
            <AlertTitle>
              {errorCode === "MEMBER_BLOCKED"
                ? "Do skupiny se přidat nemůžeš"
                : errorCode === "GROUP_INVITE_OTHER_EMAIL"
                  ? "Pozvánka je pro jiný účet"
                  : "Do skupiny se nepodařilo přidat"}
            </AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
              <span>
                {errorCode === "MEMBER_BLOCKED"
                  ? "Správce skupiny tě zablokoval, takže ti pozvánka nepomůže."
                  : accept.error.message}
              </span>
              {errorCode === "MEMBER_BLOCKED" || errorCode === "GROUP_INVITE_OTHER_EMAIL" ? null : (
                <Button
                  variant="outline"
                  className="min-h-10"
                  onClick={join}
                >
                  Zkusit znovu
                </Button>
              )}
            </AlertDescription>
          </Alert>
        ) : (
          <p
            role="status"
            className="flex items-center gap-2 text-muted-foreground"
          >
            <Loader2
              aria-hidden
              className="size-4 animate-spin"
            />
            Přidávám tě do skupiny…
          </p>
        )}
      </main>
    </>
  )
}

function InvalidGroupInvite() {
  const { user, isPending } = useSession()
  return (
    <>
      <Seo title="Pozvánka už neplatí" />
      <AppHeader />
      <InviteInvalid
        // nothing about signing up until the session is known
        isVisitor={isPending ? undefined : !user}
        description={GROUP_INVITE_INVALID}
        browse={{ to: ROUTES.groups, label: "Procházet skupiny" }}
      />
    </>
  )
}
