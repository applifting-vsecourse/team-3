import { useMutation } from "@tanstack/react-query"

import { authClient } from "@/features/auth/lib/auth-client"
import { toAuthRequestError } from "@/features/auth/lib/auth-errors"
import { afterVerificationUrl } from "@/features/auth/lib/callback-url"

export type SignUpInput = {
  /** #346: the API makes the account's full name of the first two */
  firstName: string
  lastName: string
  nickname: string
  email: string
  password: string
  /** #153: the API refuses a sign-up without both, and notes when it happened. */
  termsAccepted: boolean
  privacyAcknowledged: boolean
  ageConfirmed: boolean
  /** The page the sign-up started from; the verification link leads back there. */
  from?: string
}

type SignUpEmailBody = Parameters<typeof authClient.signUp.email>[0]

export function useSignUp() {
  return useMutation({
    mutationFn: async (input: SignUpInput) => {
      // BetterAuth handles the whole flow and sends the verification e-mail;
      // it makes no session (#236: only a verified e-mail signs in), and for
      // an address that has an account already it answers the same way.
      // no username (B-010: name, e-mail, password); the column is optional
      // the client's type knows only BetterAuth's own fields, not our consents
      const body: SignUpEmailBody &
        Pick<
          SignUpInput,
          | "firstName"
          | "lastName"
          | "nickname"
          | "termsAccepted"
          | "privacyAcknowledged"
          | "ageConfirmed"
        > = {
        // BetterAuth wants a name; the API makes it of the first name and surname anyway
        name: `${input.firstName} ${input.lastName}`,
        firstName: input.firstName,
        lastName: input.lastName,
        nickname: input.nickname,
        email: input.email,
        password: input.password,
        termsAccepted: input.termsAccepted,
        privacyAcknowledged: input.privacyAcknowledged,
        ageConfirmed: input.ageConfirmed,
        // where the link in the verification e-mail leads back to
        callbackURL: afterVerificationUrl(input.from),
      }
      const { error } = await authClient.signUp.email(body)
      if (error) throw toAuthRequestError(error, "Registrace se nepovedla. Zkus to prosím znovu.")
    },
  })
}
