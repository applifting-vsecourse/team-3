import { useMemo, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Link } from "@tanstack/react-router"
import { Loader2 } from "lucide-react"
import { useForm, useWatch } from "react-hook-form"
import { z } from "zod"

import { ROUTES } from "@/app/routes"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { emailField } from "@/lib/validation/emailField"

import { PasswordStrength } from "@/features/auth/components/sign-in/PasswordStrength"
import { useChangeEmail, useChangePassword } from "@/features/auth/hooks/useAccountMutations"
import { AuthRequestError } from "@/features/auth/lib/auth-errors"
import { preloadPasswordChecker } from "@/features/auth/lib/load-password-checker"
import { passwordSchema, passwordUserInputs } from "@/features/auth/lib/password"

export type AccountProfile = { name: string; email: string; hasPassword: boolean }

const passwordFormSchema = z
  .object({
    currentPassword: z.string().min(1, "Vyplň současné heslo"),
    newPassword: passwordSchema,
    confirmation: z.string().min(1, "Zopakuj nové heslo"),
  })
  .refine((value) => value.newPassword === value.confirmation, {
    path: ["confirmation"],
    message: "Hesla se neshodují",
  })
const emailFormSchema = z.object({ newEmail: emailField })

// BetterAuth's refusals that are about one field of the password form: shown
// at it (DESIGN.md › Forms), everything else under the form.
const PASSWORD_FIELD_OF_ERROR: Record<string, "currentPassword" | "newPassword"> = {
  INVALID_PASSWORD: "currentPassword",
  WEAK_PASSWORD: "newPassword",
  PASSWORD_COMPROMISED: "newPassword",
  PASSWORD_TOO_SHORT: "newPassword",
  PASSWORD_TOO_LONG: "newPassword",
}
const passwordFieldOfError = (error: unknown) =>
  error instanceof AuthRequestError && error.code ? PASSWORD_FIELD_OF_ERROR[error.code] : undefined

/** Účet on Nastavení, under Přihlašovací údaje: password, then e-mail, one under the other. */
export function AccountForms({ profile }: { profile: AccountProfile }) {
  return (
    <div className="flex flex-col gap-8">
      <section
        className="space-y-4"
        aria-labelledby="password-heading"
      >
        <h3
          id="password-heading"
          className="text-body font-semibold"
        >
          Heslo
        </h3>
        {profile.hasPassword ? (
          <ChangePasswordForm profile={profile} />
        ) : (
          <div className="space-y-3 text-sm">
            <p>Používáš přihlášení přes Google. Pro nastavení hesla si pošli odkaz na obnovu.</p>
            <Button
              asChild
              variant="outline"
            >
              <Link to={ROUTES.forgotPassword}>Nastavit heslo přes e-mail</Link>
            </Button>
          </div>
        )}
      </section>
      <section
        className="space-y-4"
        aria-labelledby="email-heading"
      >
        <h3
          id="email-heading"
          className="text-body font-semibold"
        >
          E-mail
        </h3>
        <ChangeEmailForm />
      </section>
    </div>
  )
}

export function ChangePasswordForm({ profile }: { profile: AccountProfile }) {
  const mutation = useChangePassword()
  const form = useForm<z.infer<typeof passwordFormSchema>>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmation: "" },
  })
  const password = useWatch({ control: form.control, name: "newPassword" })
  const userInputs = useMemo(
    () => passwordUserInputs(profile.name, profile.email),
    [profile.name, profile.email],
  )
  // #199: the strength area stays once shown (so typing doesn't move the
  // form); after a successful change the emptied field starts afresh
  const [strengthKey, setStrengthKey] = useState(0)
  const submit = form.handleSubmit(async ({ currentPassword, newPassword }) => {
    try {
      await mutation.mutateAsync({ currentPassword, newPassword })
      form.reset()
      setStrengthKey((key) => key + 1)
    } catch (error) {
      const field = passwordFieldOfError(error)
      if (field && error instanceof Error) {
        form.setError(field, { message: error.message }, { shouldFocus: true })
      }
      /* Anything else the mutation renders below the form. */
    }
  })
  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={submit}
        className="space-y-4"
      >
        <FormField
          control={form.control}
          name="currentPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Současné heslo</FormLabel>
              <FormControl>
                <Input
                  type="password"
                  autoComplete="current-password"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="newPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nové heslo</FormLabel>
              <FormControl>
                <Input
                  type="password"
                  autoComplete="new-password"
                  onFocus={preloadPasswordChecker}
                  {...field}
                />
              </FormControl>
              <PasswordStrength
                key={strengthKey}
                password={password}
                userInputs={userInputs}
              />
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="confirmation"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nové heslo znovu</FormLabel>
              <FormControl>
                <Input
                  type="password"
                  autoComplete="new-password"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        {mutation.error && !passwordFieldOfError(mutation.error) ? (
          <Alert variant="destructive">
            <AlertDescription>{mutation.error.message}</AlertDescription>
          </Alert>
        ) : null}
        {mutation.isSuccess ? (
          <p
            role="status"
            className="text-sm"
          >
            Heslo je změněné. Ostatní přihlášení jsou ukončená.
          </p>
        ) : null}
        {/* outline like every button on Nastavení (Figma B-12d) */}
        <Button
          type="submit"
          variant="outline"
          disabled={mutation.isPending || form.formState.isSubmitting}
        >
          {mutation.isPending ? <Loader2 className="animate-spin" /> : null}
          Změnit heslo
        </Button>
      </form>
    </Form>
  )
}

export function ChangeEmailForm() {
  const mutation = useChangeEmail()
  const form = useForm<z.infer<typeof emailFormSchema>>({
    resolver: zodResolver(emailFormSchema),
    defaultValues: { newEmail: "" },
  })
  const submit = form.handleSubmit(async ({ newEmail }) => {
    try {
      await mutation.mutateAsync(newEmail)
      form.reset()
    } catch {
      /* The mutation error is rendered below. */
    }
  })
  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={submit}
        className="space-y-4"
      >
        <FormField
          control={form.control}
          name="newEmail"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nový e-mail</FormLabel>
              <FormControl>
                <Input
                  type="email"
                  autoComplete="email"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <p className="text-sm text-muted-foreground">
          Nová adresa začne platit až po ověření odkazem v e-mailu.
        </p>
        {mutation.error ? (
          <Alert variant="destructive">
            <AlertDescription>{mutation.error.message}</AlertDescription>
          </Alert>
        ) : null}
        {mutation.isSuccess ? (
          <p
            role="status"
            className="text-sm"
          >
            {/* the old address confirms first, then the new one (QA-A291); a taken address gets
                no e-mail and the answer is the same, so nobody learns who has an account */}
            Pokud novou adresu lze použít, přijde na tvou současnou adresu odkaz pro potvrzení
            změny. Pak přijde ověření na novou adresu. Do té doby platí původní.
          </p>
        ) : null}
        <Button
          type="submit"
          variant="outline"
          disabled={mutation.isPending || form.formState.isSubmitting}
        >
          {mutation.isPending ? <Loader2 className="animate-spin" /> : null}
          Změnit e-mail
        </Button>
      </form>
    </Form>
  )
}
