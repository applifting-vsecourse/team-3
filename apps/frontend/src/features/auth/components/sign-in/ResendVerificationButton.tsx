import type { ComponentProps } from "react"
import { useLocation } from "@tanstack/react-router"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"

import { useResendVerificationEmail } from "@/features/auth/hooks/useResendVerificationEmail"
import { useSession } from "@/features/auth/hooks/useSession"
import { resendFrom } from "@/features/auth/lib/callback-url"

type ResendVerificationButtonProps = Pick<ComponentProps<typeof Button>, "variant" | "size"> & {
  email: string
  /**
   * The page the new link leads back to; this page when left out. „Ověř si
   * e-mail“ on the sign-in and sign-up gives the page they were opened for
   * (#236): coming back to the sign-in itself would lead nowhere.
   */
  from?: string
  /** The link is on its way, or the e-mail turned out to be verified already. */
  onDone?: () => void
}

/**
 * „Poslat odkaz znovu“ (#58): a new verification link that leads back to this
 * page. On „Ověř si e-mail“ after the sign-up or a refused sign-in (#236), and
 * in the dialog after a link that didn't work (#155).
 */
export function ResendVerificationButton({
  email,
  from,
  onDone,
  ...buttonProps
}: ResendVerificationButtonProps) {
  const resend = useResendVerificationEmail()
  const location = useLocation()
  const { user } = useSession()

  return (
    <Button
      {...buttonProps}
      disabled={resend.isPending}
      onClick={() =>
        resend.mutate(
          { email, from: from ?? resendFrom(location) },
          {
            onSuccess: (result) => {
              if (result === "already-verified") {
                toast.success("E-mail už je ověřený.")
              } else if (user) {
                toast.success(`Nový odkaz je na cestě na ${email}. Platí 24 hodin.`)
              } else {
                // signed out, BetterAuth answers the same for a verified e-mail and sends
                // nothing, so it can't be promised (QA-A263)
                toast.success(
                  `Pokud e-mail čeká na ověření, nový odkaz je na cestě na ${email}. Platí 24 hodin. Už je ověřený? Rovnou se přihlas.`,
                )
              }
              onDone?.()
            },
            onError: (error) => toast.error(error.message),
          },
        )
      }
    >
      {resend.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
      Poslat odkaz znovu
    </Button>
  )
}
