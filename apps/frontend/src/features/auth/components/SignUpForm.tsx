import { useMemo, type ReactNode } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2 } from "lucide-react"
import { useForm, useWatch, type Control } from "react-hook-form"
import { z } from "zod"

import { ROUTES } from "@/app/routes"
import { LegalLink } from "@/components/LegalLink"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  useRevealFormErrors,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"

import { PasswordStrength } from "@/features/auth/components/PasswordStrength"
import { preloadPasswordChecker } from "@/features/auth/lib/load-password-checker"
import {
  lastNameSchema,
  nameSchema,
  NICKNAME_DESCRIPTION,
  nicknameSchema,
} from "@/features/auth/lib/name"
import { passwordSchema, passwordUserInputs } from "@/features/auth/lib/password"

// B-010: name, e-mail and password; #153: the password twice and both consents;
// #346: the name as a first name, a surname and a nickname
const schema = z
  .object({
    firstName: nameSchema,
    lastName: lastNameSchema,
    nickname: nicknameSchema,
    email: z.string().trim().min(1, "Vyplň e-mail").email("Tohle není platný e-mail"),
    password: passwordSchema,
    passwordConfirmation: z.string().min(1, "Zopakuj heslo"),
    termsAccepted: z
      .boolean()
      .refine(Boolean, "Bez souhlasu s podmínkami užívání se zaregistrovat nejde"),
    privacyAcknowledged: z
      .boolean()
      .refine(Boolean, "Potvrď, že bereš na vědomí zpracování osobních údajů"),
    ageConfirmed: z.boolean().refine(Boolean, "Potvrď, že ti je alespoň 18 let"),
  })
  // runs even while other fields are wrong, so the mismatch shows straight away
  .refine((values) => values.password === values.passwordConfirmation, {
    path: ["passwordConfirmation"],
    message: "Hesla se neshodují",
  })

type FormValues = z.infer<typeof schema>

/** What the sign-up sends: the repeated password stays in the form. */
export type SignUpValues = Omit<FormValues, "passwordConfirmation">

const defaultValues: FormValues = {
  firstName: "",
  lastName: "",
  nickname: "",
  email: "",
  password: "",
  passwordConfirmation: "",
  termsAccepted: false,
  privacyAcknowledged: false,
  ageConfirmed: false,
}

type SignUpFormProps = {
  isLoading: boolean
  errorMessage?: string | null
  onSubmit: (values: SignUpValues) => void | Promise<void>
}

/** Figma B-01 (#37): one account for joining events and organizing them. */
export function SignUpForm({ isLoading, errorMessage, onSubmit }: SignUpFormProps) {
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    // useRevealFormErrors focuses instead, after scrolling its own way
    shouldFocusError: false,
    defaultValues,
  })
  // on a phone, the server's answer at the top is off-screen once one taps the button (#291)
  const formRef = useRevealFormErrors(form, errorMessage)

  const submit = ({ passwordConfirmation: _repeated, ...values }: FormValues) => onSubmit(values)

  // a password made of the name, the nickname or the e-mail is weak (#153)
  const [firstName, lastName, nickname, email] = useWatch({
    control: form.control,
    name: ["firstName", "lastName", "nickname", "email"],
  })
  const userInputs = useMemo(
    () => passwordUserInputs(`${firstName} ${lastName} ${nickname}`, email),
    [firstName, lastName, nickname, email],
  )

  return (
    <Form {...form}>
      <form
        ref={formRef}
        noValidate
        onSubmit={form.handleSubmit(submit)}
        className="space-y-4"
      >
        {errorMessage ? (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : null}

        <FormField
          control={form.control}
          name="firstName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Jméno *</FormLabel>
              <FormControl>
                <Input
                  aria-required
                  autoComplete="given-name"
                  className="h-11"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="lastName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Příjmení *</FormLabel>
              <FormControl>
                <Input
                  aria-required
                  autoComplete="family-name"
                  className="h-11"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="nickname"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Přezdívka *</FormLabel>
              <FormControl>
                <Input
                  placeholder="např. Péťa"
                  aria-required
                  autoComplete="nickname"
                  className="h-11"
                  {...field}
                />
              </FormControl>
              <FormDescription>{NICKNAME_DESCRIPTION}</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>E-mail *</FormLabel>
              <FormControl>
                <Input
                  type="email"
                  placeholder="např. jana@example.com"
                  aria-required
                  autoComplete="email"
                  className="h-11"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="password"
          // once the form has been sent, a changed password checks the repeated one
          // again, so „Hesla se neshodují“ goes away when they match
          rules={{ deps: "passwordConfirmation" }}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Heslo *</FormLabel>
              <FormControl>
                <Input
                  type="password"
                  aria-required
                  autoComplete="new-password"
                  className="h-11"
                  {...field}
                  // the strength meter's dictionaries, ready by the time the rule is met
                  onFocus={preloadPasswordChecker}
                />
              </FormControl>
              <PasswordStrength
                password={field.value}
                userInputs={userInputs}
              />
              <FormDescription>Aspoň 10 znaků, písmeno a číslice.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="passwordConfirmation"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Heslo znovu *</FormLabel>
              <FormControl>
                <Input
                  type="password"
                  aria-required
                  autoComplete="new-password"
                  className="h-11"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="space-y-3 pt-2">
          <ConsentField
            control={form.control}
            name="ageConfirmed"
          >
            Je mi alespoň 18 let
          </ConsentField>
          <ConsentField
            control={form.control}
            name="termsAccepted"
          >
            Souhlasím s <LegalLink to={ROUTES.terms}>podmínkami užívání</LegalLink>
          </ConsentField>
          <ConsentField
            control={form.control}
            name="privacyAcknowledged"
          >
            Beru na vědomí <LegalLink to={ROUTES.privacy}>zpracování osobních údajů</LegalLink>
          </ConsentField>
        </div>

        <Button
          type="submit"
          size="lg"
          className="h-11 w-full"
          disabled={isLoading}
        >
          {isLoading ? <Loader2 className="size-4 animate-spin" /> : null}
          Zaregistrovat se
        </Button>
      </form>
    </Form>
  )
}

type ConsentFieldProps = {
  control: Control<FormValues>
  name: "termsAccepted" | "privacyAcknowledged" | "ageConfirmed"
  children: ReactNode
}

/** #153: a required checkbox; its label carries the link to the page it is about. */
function ConsentField({ control, name, children }: ConsentFieldProps) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
          <FormControl>
            <Checkbox
              ref={field.ref}
              name={field.name}
              // a screen reader says the consent is required (aria-required)
              required
              checked={field.value}
              onCheckedChange={(checked) => field.onChange(checked === true)}
              onBlur={field.onBlur}
            />
          </FormControl>
          {/* block + leading-normal: a label that wraps on a phone keeps its lines apart */}
          <FormLabel className="block leading-normal font-normal">{children}</FormLabel>
          <FormMessage className="col-start-2" />
        </FormItem>
      )}
    />
  )
}
