import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Loader2 } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { BandButton } from "@/components/PageBand/BandButton"
import { PageBand } from "@/components/PageBand/PageBand"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { apiErrorCode } from "@/lib/api-client"

import { EMAIL_GROUP_LABELS } from "@/features/notifications/components/EmailPreferences"
import {
  emailUnsubscribeQueryOptions,
  useSetEmailSubscription,
} from "@/features/notifications/hooks/useEmailUnsubscribe"

/**
 * „Odhlásit tyhle e-maily“ from an e-mail's footer (QA-A059): without signing in, as Meetup,
 * Eventbrite and Strava. Opening it changes nothing (a mail scanner opens links too), one click
 * turns off the one switch of the e-mail settings (PO-13) and „Vrátit“ brings it back. The
 * upozornění in the app stay either way.
 */
export function EmailUnsubscribe({ token }: { token: string }) {
  const query = useQuery(emailUnsubscribeQueryOptions(token))
  const change = useSetEmailSubscription(token)
  const settings = (
    <BandButton
      asChild
      variant="outline"
    >
      <Link to={ROUTES.settings}>Nastavení e-mailů</Link>
    </BandButton>
  )

  if (query.error) {
    const isInvalid = apiErrorCode(query.error) === "UNSUBSCRIBE_LINK_INVALID"
    return (
      <main className="flex-1">
        <PageBand
          title={isInvalid ? "Odkaz na odhlášení neplatí" : "Odhlášení se nepodařilo načíst"}
          description={
            isInvalid
              ? "E-maily si vypneš v nastavení účtu, po přihlášení."
              : "Zkontroluj připojení a zkus to znovu."
          }
        >
          <div className="flex flex-wrap gap-3 pt-1">
            {isInvalid ? null : (
              <BandButton onClick={() => void query.refetch()}>Zkusit znovu</BandButton>
            )}
            {settings}
          </div>
        </PageBand>
      </main>
    )
  }

  if (!query.data) {
    return (
      <main className="flex-1">
        <PageBand
          title="Odhlášení e-mailů"
          description={<span role="status">Načítám…</span>}
        />
      </main>
    )
  }

  const { group, isSubscribed } = query.data
  const label = EMAIL_GROUP_LABELS[group]
  return (
    <main className="flex-1">
      <PageBand
        title={isSubscribed ? "Odhlásit tyhle e-maily?" : "Odhlášeno"}
        description={
          isSubscribed
            ? `Přestaneme ti posílat e-maily „${label}“. Upozornění v aplikaci zůstanou.`
            : `E-maily „${label}“ ti už nepřijdou. Upozornění v aplikaci zůstanou.`
        }
      >
        <div className="flex flex-wrap gap-3 pt-1">
          <BandButton
            variant={isSubscribed ? "default" : "outline"}
            disabled={change.isPending}
            onClick={() => change.mutate(!isSubscribed)}
          >
            {change.isPending ? <Loader2 className="animate-spin" /> : null}
            {isSubscribed ? "Odhlásit" : "Vrátit"}
          </BandButton>
          {settings}
        </div>
        {change.isError ? (
          <Alert
            variant="destructive"
            className="mt-3"
          >
            <AlertDescription>Změnu se nepodařilo uložit. Zkus to znovu.</AlertDescription>
          </Alert>
        ) : null}
      </PageBand>
    </main>
  )
}
