import { useState } from "react"
import { createFileRoute, Link, redirect } from "@tanstack/react-router"
import { z } from "zod"

import { ROUTES } from "@/app/routes"
import { AuthLayout } from "@/components/AuthLayout"
import { Seo } from "@/components/Seo"

import { authSessionQueryOptions } from "@/features/auth/api/authSessionQueryOptions"
import type { InboxCredentials } from "@/features/auth/api/simulatedInbox"
import { GoogleSignIn } from "@/features/auth/components/sign-in/GoogleSignIn"
import { SignUpForm, type SignUpValues } from "@/features/auth/components/sign-in/SignUpForm"
import { VerifyEmailStep } from "@/features/auth/components/sign-in/VerifyEmailStep"
import { useSignUp } from "@/features/auth/hooks/useSignUp"
import { googleSignInErrorMessage } from "@/features/auth/lib/auth-errors"
import { authBackLink, safeRedirect } from "@/features/auth/lib/redirect"
import { UpcomingEvents } from "@/features/events/components/home/UpcomingEvents"
import { InviteBanner } from "@/features/invites/components/InviteBanner"
import { pendingInvite } from "@/features/invites/lib/invite"

// `from`: the page to come back to, e.g. the event (B-012); `error`: why
// Google sent the user back here without signing in (#198), as on /login
const signUpSearchParamsSchema = z.object({
  // TanStack parses `?from=123` into a number: such a `from` is dropped, not an error page
  from: z.string().optional().catch(undefined),
  error: z.string().optional().catch(undefined),
})

export const Route = createFileRoute("/signup")({
  component: SignUpPage,
  validateSearch: signUpSearchParamsSchema,
  loaderDeps: ({ search }) => ({ from: search.from }),
  loader: async ({ context, deps }) => {
    const session = await context.queryClient.ensureQueryData(authSessionQueryOptions())
    if (!session) return
    throw redirect({ href: safeRedirect(deps.from, ROUTES.events) })
  },
})

function SignUpPage() {
  const { from, error } = Route.useSearch()
  const signUp = useSignUp()
  const [errorMessage, setErrorMessage] = useState<string | null>(
    error ? googleSignInErrorMessage(error, "signup") : null,
  )
  // #236: signed up, not signed in: the link from the e-mail comes first
  const [signedUp, setSignedUp] = useState<InboxCredentials | null>(null)
  // #406: a friend's invite, from `from` or remembered in this browser
  const [inviteCode] = useState(() => pendingInvite(from))

  const handleSubmit = async (values: SignUpValues) => {
    setErrorMessage(null)
    try {
      // the verification link leads back to `from`, and from there to signing in
      await signUp.mutateAsync({ ...values, from })
      setSignedUp({ email: values.email, password: values.password })
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Registrace se nepovedla. Zkus to prosím znovu.",
      )
    }
  }

  const signInLink = (label: string) => (
    <Link
      to={ROUTES.login}
      search={{ from }}
      // switching between sign-in and sign-up doesn't pile up in the history
      replace
      className="font-medium text-foreground underline underline-offset-4"
    >
      {label}
    </Link>
  )

  if (signedUp) {
    return (
      <>
        <Seo title="Ověř si e-mail" />
        <AuthLayout
          aside={<UpcomingEvents />}
          back={authBackLink(from)}
          title="Ověř si e-mail"
          // the same for an address that already has an account: it doesn't tell which do
          description={`Odkaz k ověření jsme poslali na ${signedUp.email}. Jestli už tu účet máš, rovnou se přihlas.`}
          footer={signInLink("Zpět na přihlášení")}
        >
          <VerifyEmailStep
            email={signedUp.email}
            password={signedUp.password}
            from={from}
          />
        </AuthLayout>
      </>
    )
  }

  return (
    <>
      <Seo title="Registrace" />
      <AuthLayout
        aside={<UpcomingEvents />}
        back={authBackLink(from)}
        title="Registrace"
        description="Jeden účet pro přihlašování na akce i jejich pořádání."
        footer={<>Už máš účet? {signInLink("Přihlas se")}</>}
      >
        <InviteBanner code={inviteCode} />
        <SignUpForm
          isLoading={signUp.isPending}
          errorMessage={errorMessage}
          onSubmit={handleSubmit}
        />
        <GoogleSignIn
          from={from}
          startedOn={ROUTES.signup}
        />
      </AuthLayout>
    </>
  )
}
