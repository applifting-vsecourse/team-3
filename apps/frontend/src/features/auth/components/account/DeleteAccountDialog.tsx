import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Link } from "@tanstack/react-router"
import { Loader2, Trash2 } from "lucide-react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { ROUTES } from "@/app/routes"
import { DESTRUCTIVE_TRIGGER_CLASS } from "@/components/DestructiveSection/DestructiveSection"
import { FormDialog } from "@/components/FormDialog/FormDialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { apiErrorCode } from "@/lib/api-client"

import type { AccountSummary } from "@/features/auth/api/accountApi"
import { useDeleteAccount } from "@/features/auth/hooks/useAccountActions"
import { useGoogleSignIn } from "@/features/auth/hooks/useGoogleSignIn"

// the API's refusals that belong to the one field of the dialog; anything else goes under it
const FIELD_ERRORS = new Set(["PASSWORD_REQUIRED", "INVALID_PASSWORD", "CONFIRMATION_MISMATCH"])

const normalize = (text: string) => text.trim().replace(/\s+/g, " ").toLocaleLowerCase("cs")

/**
 * „Smazat účet“ (B-080, #64) with its confirmation: what happens, said before
 * it does, and the proof that it is the owner (OWASP re-authentication) — the
 * password, or for an account without one (Google) the phrase. The server's
 * refusal shows at the field (DESIGN.md › Forms). Destructive only inside the
 * dialog, as „Deaktivovat skupinu“. A Google account signed in too long ago
 * gets one button to sign in again instead of a phrase the server would
 * refuse (QA-A246, GitHub sudo mode / Google „Verify it's you“).
 */
export function DeleteAccountDialog({ summary }: { summary: AccountSummary }) {
  const [isOpen, setIsOpen] = useState(false)
  const remove = useDeleteAccount()
  const googleSignIn = useGoogleSignIn(ROUTES.login)
  const { hasPassword, confirmationPhrase } = summary
  // known beforehand from the summary, or only from the refusal when the page sat open past freshAge
  const shouldSignInAgain =
    !hasPassword &&
    (summary.needsReauthentication ||
      (remove.error !== null && apiErrorCode(remove.error) === "REAUTHENTICATION_REQUIRED"))
  const schema = z.object({
    secret: hasPassword
      ? z.string().min(1, "Napiš svoje heslo")
      : z
          .string()
          .refine(
            (value) => normalize(value) === confirmationPhrase,
            `Napiš přesně „${confirmationPhrase}“`,
          ),
  })
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { secret: "" },
  })
  const otherError = shouldSignInAgain
    ? googleSignIn.error
    : remove.error && !FIELD_ERRORS.has(apiErrorCode(remove.error) ?? "")
      ? remove.error
      : null

  const submit = form.handleSubmit(async ({ secret }) => {
    try {
      await remove.mutateAsync(hasPassword ? { password: secret } : { confirmation: secret })
    } catch (error) {
      if (FIELD_ERRORS.has(apiErrorCode(error) ?? "") && error instanceof Error) {
        form.setError("secret", { message: error.message }, { shouldFocus: true })
      }
    }
  })

  return (
    <FormDialog
      isOpen={isOpen}
      // a password is no text worth asking about
      hasUnsavedText={false}
      isSending={remove.isPending}
      onOpenChange={(isNowOpen) => {
        setIsOpen(isNowOpen)
        if (!isNowOpen) {
          form.reset()
          remove.reset()
        }
      }}
    >
      <DialogTrigger asChild>
        {/* quiet on the page: the filled red is the dialog's, which confirms it */}
        <Button
          variant="ghost"
          className={DESTRUCTIVE_TRIGGER_CLASS}
        >
          <Trash2 />
          Smazat účet
        </Button>
      </DialogTrigger>
      <DialogContent shape="panel">
        <Form {...form}>
          <form
            noValidate
            onSubmit={submit}
            className="flex flex-col gap-4"
          >
            <DialogHeader>
              <DialogTitle>Smazat účet?</DialogTitle>
              {/* the whole „what happens“ is the description, so a screen reader reads it
                  when the dialog opens (review #514) */}
              <DialogDescription asChild>
                <div className="flex flex-col gap-3 text-left text-foreground">
                  <p className="text-muted-foreground">
                    Smazání nejde vrátit. Jestli chceš svoje data mít, stáhni si je nejdřív.
                  </p>
                  <ul className="flex list-disc flex-col gap-1 pl-5">
                    {summary.upcomingOrganizedCount > 0 ? (
                      <li>
                        Tvoje nadcházející akce se zruší ({summary.upcomingOrganizedCount}) a
                        účastníkům přijde upozornění.
                      </li>
                    ) : null}
                    <li>
                      Z nadcházejících akcí se odhlásíš, ze skupin odejdeš a přátelství se zruší.
                    </li>
                    <li>
                      U proběhlých akcí a hodnocení bude místo tvého jména „Smazaný uživatel“.
                    </li>
                    <li>
                      Přihlásit se už nepůjde. Stejný e-mail můžeš později použít k nové registraci.
                    </li>
                  </ul>
                  {summary.groupsRunAlone.length ? (
                    <>
                      <p>
                        Tyhle skupiny nemají jiného správce. Ve správě skupiny předej správcovství
                        některému členovi, jinak se skupina deaktivuje a její nadcházející akce se
                        zruší:
                      </p>
                      <ul
                        aria-label="Skupiny bez jiného správce"
                        className="flex list-disc flex-col gap-1 pl-5"
                      >
                        {summary.groupsRunAlone.map((group) => (
                          <li key={group.id}>
                            {/* „Předat správcovství“ lives in the group's management (#509) */}
                            <Link
                              to="/skupiny/$groupId/sprava"
                              params={{ groupId: group.id }}
                              className="underline underline-offset-4"
                            >
                              {group.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                </div>
              </DialogDescription>
            </DialogHeader>
            {shouldSignInAgain ? (
              <p>
                Kvůli bezpečnosti se nejdřív znovu přihlas přes Google. Pak „Smazat účet“ otevři
                znovu a účet smažeš.
              </p>
            ) : (
              <FormField
                control={form.control}
                name="secret"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {hasPassword ? "Heslo" : `Pro potvrzení napiš „${confirmationPhrase}“`}
                    </FormLabel>
                    <FormControl>
                      <Input
                        type={hasPassword ? "password" : "text"}
                        autoComplete={hasPassword ? "current-password" : "off"}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {otherError ? (
              <Alert variant="destructive">
                <AlertDescription>{otherError.message}</AlertDescription>
              </Alert>
            ) : null}
            <DialogFooter>
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="outline"
                >
                  Zpět
                </Button>
              </DialogClose>
              {shouldSignInAgain ? (
                <Button
                  type="button"
                  disabled={googleSignIn.isPending}
                  onClick={() => googleSignIn.mutate(ROUTES.settings)}
                >
                  {googleSignIn.isPending ? <Loader2 className="animate-spin" /> : null}
                  Přihlásit se přes Google
                </Button>
              ) : (
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={remove.isPending}
                >
                  {remove.isPending ? <Loader2 className="animate-spin" /> : null}
                  Smazat účet
                </Button>
              )}
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </FormDialog>
  )
}
