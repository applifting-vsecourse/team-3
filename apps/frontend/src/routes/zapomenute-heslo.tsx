import { useState } from "react"
import { createFileRoute, Link } from "@tanstack/react-router"
import { z } from "zod"

import { ROUTES } from "@/app/routes"
import { AuthLayout } from "@/components/AuthLayout"
import { Seo } from "@/components/Seo"

import { ForgotPasswordForm } from "@/features/auth/components/sign-in/ForgotPasswordForm"
import { useRequestPasswordReset } from "@/features/auth/hooks/usePasswordReset"
import { rememberResetFrom } from "@/features/auth/lib/resetReturn"

export const Route = createFileRoute("/zapomenute-heslo")({
  component: ForgotPasswordPage,
  // where signing in started (QA-A143); a number or anything else is dropped
  validateSearch: z.object({ from: z.string().optional().catch(undefined) }),
})

function ForgotPasswordPage() {
  const { from } = Route.useSearch()
  const request = useRequestPasswordReset()
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleSubmit = async ({ email }: { email: string }) => {
    setErrorMessage(null)
    try {
      await request.mutateAsync(email)
      rememberResetFrom(from)
      setSentTo(email)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Odkaz se nepodařilo odeslat")
    }
  }

  return (
    <>
      <Seo title="Zapomenuté heslo" />
      <AuthLayout
        title="Zapomenuté heslo"
        description="Pošleme ti odkaz, přes který si nastavíš nové heslo."
        footer={
          <Link
            to={ROUTES.login}
            search={from ? { from } : {}}
            className="font-medium text-foreground underline underline-offset-4"
          >
            Zpět na přihlášení
          </Link>
        }
      >
        {sentTo ? (
          // the same answer whether or not the e-mail has an account
          <p role="status">
            Pokud k e-mailu <span className="font-semibold">{sentTo}</span> existuje účet, poslali
            jsme na něj odkaz pro nastavení nového hesla. Odkaz platí 1 hodinu.
          </p>
        ) : (
          <ForgotPasswordForm
            isLoading={request.isPending}
            errorMessage={errorMessage}
            onSubmit={handleSubmit}
          />
        )}
      </AuthLayout>
    </>
  )
}
