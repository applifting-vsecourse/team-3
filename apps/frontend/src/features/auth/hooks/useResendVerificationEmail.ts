import { useMutation, useQueryClient } from "@tanstack/react-query"

import { authKeys } from "@/lib/auth-keys"

import { simulatedInboxKeys } from "@/features/auth/api/simulatedInbox"
import { authClient } from "@/features/auth/lib/auth-client"
import { toAuthRequestError } from "@/features/auth/lib/auth-errors"
import { afterVerificationUrl } from "@/features/auth/lib/callback-url"

type ResendInput = {
  email: string
  /** The page to come back to after verifying, as `resendFrom` gives it. */
  from?: string
}

/** For the window around the form or the button, which mustn't close while it is being sent. */
export const resendVerificationKey = ["auth", "resend-verification"] as const

/**
 * Sends a new verification link (it works for 24 hours, B-011); BetterAuth
 * limits how often. If the e-mail was verified meanwhile, e.g. in another
 * tab, it refreshes the session instead. BetterAuth says so only to the signed-in
 * account; signed out it answers „sent“ for a verified e-mail too (QA-A263).
 */
export function useResendVerificationEmail() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: resendVerificationKey,
    mutationFn: async ({ email, from }: ResendInput): Promise<"sent" | "already-verified"> => {
      const { error } = await authClient.sendVerificationEmail({
        email,
        // like the link from the sign-up, it leads back where the user was (B-012)
        callbackURL: afterVerificationUrl(from),
      })
      if (error?.code === "EMAIL_ALREADY_VERIFIED") return "already-verified"
      if (error) throw toAuthRequestError(error, "Odkaz se nepodařilo odeslat. Zkus to znovu.")
      return "sent"
    },
    onSuccess: (result) => {
      if (result === "already-verified") {
        void queryClient.invalidateQueries({ queryKey: authKeys.session() })
      } else {
        // where e-mails are simulated, the new one is there to open (#58)
        void queryClient.invalidateQueries({ queryKey: simulatedInboxKeys.all() })
      }
    },
  })
}
