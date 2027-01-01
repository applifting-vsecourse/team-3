import { useState, type MouseEvent } from "react"
import { useIsMutating } from "@tanstack/react-query"
import {
  Link,
  useLocation,
  useNavigate,
  useRouter,
  type ParsedLocation,
} from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

import type { SessionUser } from "@/features/auth/api/authSessionQueryOptions"
import { resendVerificationKey } from "@/features/auth/hooks/useResendVerificationEmail"
import { useSession } from "@/features/auth/hooks/useSession"
import { resendFrom } from "@/features/auth/lib/callback-url"
import { redirectFrom } from "@/features/auth/lib/redirect"
import type { VerificationResult } from "@/features/auth/lib/verification-result"

import { ResendVerificationButton } from "./ResendVerificationButton"
import { ResendVerificationForm } from "./ResendVerificationForm"

/** BetterAuth's codes on a link that didn't work, said shortly. */
const REASONS: Record<string, string> = {
  TOKEN_EXPIRED: "Odkaz už vypršel.",
  INVALID_TOKEN: "Odkaz je neplatný.",
  USER_NOT_FOUND: "Účet k tomuto odkazu už neexistuje.",
  INVALID_USER: "Odkaz patří jinému účtu. Otevři ho po odhlášení z aktuálního účtu.",
}

/**
 * The button that closes the dialog says what is under it: the event the
 * sign-up started on, or the events. Any other page (a group, Moje akce…)
 * stays „Pokračovat“.
 */
const continueLabel = (pathname: string) => {
  if (/^\/akce\/(?!nova\/?$)[^/]+\/?$/.test(pathname)) return "Zpět na akci"
  if (pathname === ROUTES.events) return "Procházet akce"
  return "Pokračovat"
}

/**
 * Figma B-02 as a dialog (#155): what the link in the verification e-mail
 * did, over the page the sign-up started from rather than on an empty page of
 * its own. /email-overen leads there with the result in the history state;
 * mounted once in the root. Closing takes the result out of that history
 * entry, so neither a reload nor „Zpět“ to the page shows it again.
 */
export function EmailVerifiedDialog() {
  const location = useLocation()
  const navigate = useNavigate()
  const router = useRouter()
  const { user } = useSession()
  const isSending = useIsMutating({ mutationKey: resendVerificationKey }) > 0
  const result = location.state.emailVerification
  // the content stays while the dialog fades out, after the result is gone
  const [shownResult, setShownResult] = useState(result)
  if (result && result !== shownResult) setShownResult(result)

  const close = () =>
    void navigate({
      href: location.href,
      replace: true,
      resetScroll: false,
      state: (prev) => ({ ...prev, emailVerification: undefined }),
    })

  // Clear the page we leave before the link pushes /login, so it remains a
  // clean Back target after sign-in replaces the login page. Browser history
  // batches writes into one per tick (the last one wins), so the replace has to
  // be flushed before the push, or it never reaches the entry we leave.
  // Sign-in opened in a new tab or window (Ctrl/Cmd/Shift-click) leaves this
  // page, and its dialog, as they are.
  const beforeSignIn = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return
    }
    router.history.replace(location.href, { ...location.state, emailVerification: undefined })
    router.history.flush()
  }

  return (
    <Dialog
      open={Boolean(result)}
      isSending={isSending}
      onOpenChange={(isOpen) => {
        if (!isOpen) close()
      }}
    >
      <DialogContent
        // a visitor whose link failed gets a field for a new one
        shape={shownResult?.error && !user ? "panel" : "question"}
        showCloseButton
      >
        {shownResult ? (
          <VerificationOutcome
            result={shownResult}
            user={user}
            location={location}
            onDone={close}
            onBeforeSignIn={beforeSignIn}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

type VerificationOutcomeProps = {
  result: VerificationResult
  user: SessionUser | null
  /** The page under the dialog. */
  location: ParsedLocation
  /** A new link is on its way: nothing left to do here. */
  onDone: () => void
  onBeforeSignIn: (event: MouseEvent<HTMLAnchorElement>) => void
}

function VerificationOutcome({
  result,
  user,
  location,
  onDone,
  onBeforeSignIn,
}: VerificationOutcomeProps) {
  const label = continueLabel(location.pathname)
  // A session belongs to the currently signed-in account, which need not be
  // the account from the link. Never turn a failed link into a success.
  const isVerified = !result.error
  const reason = result.error ? (REASONS[result.error] ?? "Odkaz je neplatný.") : null
  // Signed out over the sign-in form, „Přihlásit se“ just closes the dialog
  // onto it: a second button closing it too would only say the same thing.
  const closeButton =
    !user && location.pathname === ROUTES.login ? null : (
      <DialogClose asChild>
        <Button variant={isVerified && user ? "default" : "outline"}>{label}</Button>
      </DialogClose>
    )

  // the link on the old address (QA-A291): nothing is verified yet, the new address is next
  if (isVerified && result.emailChangeConfirmed) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Změna e-mailu je potvrzená</DialogTitle>
          <DialogDescription>
            Teď ještě otevři odkaz, který jsme poslali na novou adresu. Do té doby platí původní.
          </DialogDescription>
        </DialogHeader>
        {closeButton ? <DialogFooter>{closeButton}</DialogFooter> : null}
      </>
    )
  }

  if (isVerified) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>E-mail je ověřený</DialogTitle>
          <DialogDescription>
            {user?.emailVerified
              ? "Teď se můžeš hlásit na akce a zakládat vlastní akce i skupiny."
              : "Pro pokračování se přihlas k ověřenému účtu."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          {closeButton}
          {!user ? (
            <SignInAction
              location={location}
              onBeforeSignIn={onBeforeSignIn}
            />
          ) : null}
        </DialogFooter>
      </>
    )
  }

  let guidance = "Zadej e-mail a pošli si nový odkaz. Už máš e-mail ověřený? Přihlas se."
  let action = !user ? (
    <SignInAction
      location={location}
      onBeforeSignIn={onBeforeSignIn}
      variant="outline"
    />
  ) : null
  if (user && !user.emailVerified) {
    guidance = "Pro aktuální účet si můžeš poslat nový odkaz, platí 24 hodin."
    action = (
      <ResendVerificationButton
        email={user.email}
        onDone={onDone}
      />
    )
  } else if (user && location.pathname === ROUTES.settings) {
    // the e-mail form is right under the dialog (QA-A136)
    guidance = "Nový odkaz ke změně e-mailu si vyžádej tady v Nastavení."
  } else if (user && location.pathname === ROUTES.profile) {
    // a change link sent before QA-A136 still leads to the profile, where the form isn't
    guidance = "Nový odkaz ke změně e-mailu si vyžádej v Nastavení."
    action = (
      <Button asChild>
        <Link to={ROUTES.settings}>Otevřít Nastavení</Link>
      </Button>
    )
  } else if (user) {
    guidance =
      "Pokud odkaz patří aktuálnímu účtu, e-mail už máš ověřený a nic dalšího dělat nemusíš."
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>E-mail se nepodařilo ověřit</DialogTitle>
        <DialogDescription>
          {reason} {guidance}
        </DialogDescription>
      </DialogHeader>
      {!user ? <ResendVerificationForm from={resendFrom(location) ?? ROUTES.events} /> : null}
      <DialogFooter>
        {closeButton}
        {action}
      </DialogFooter>
    </>
  )
}

function SignInAction({
  location,
  onBeforeSignIn,
  variant = "default",
}: {
  location: ParsedLocation
  onBeforeSignIn: (event: MouseEvent<HTMLAnchorElement>) => void
  variant?: "default" | "outline"
}) {
  if (location.pathname === ROUTES.login) {
    // The sign-in form is already under the dialog; preserve its existing from.
    return (
      <DialogClose asChild>
        <Button variant={variant}>Přihlásit se</Button>
      </DialogClose>
    )
  }
  return (
    <Button
      asChild
      variant={variant}
    >
      <Link
        to={ROUTES.login}
        search={{ from: redirectFrom(location) }}
        onClick={onBeforeSignIn}
      >
        Přihlásit se
      </Link>
    </Button>
  )
}
