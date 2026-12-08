import { useQuery } from "@tanstack/react-query"
import { Download, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { LegalLinks } from "@/components/LegalLinks/LegalLinks"
import { Button } from "@/components/ui/button"

import { accountSummaryQueryOptions } from "@/features/auth/api/accountApi"
import { useDownloadMyData } from "@/features/auth/hooks/useAccountActions"

import { DeleteAccountDialog } from "./DeleteAccountDialog"

/**
 * The end of Nastavení (B-080, #64): the data to take along, then the way out, as Strava's and
 * GitHub's account pages have them — download first, delete under it, last on the page
 * (destructive actions apart, at the bottom). No card (DESIGN.md › Layout).
 */
export function AccountSection({ viewerId }: { viewerId: string }) {
  const summary = useQuery(accountSummaryQueryOptions(viewerId))
  const download = useDownloadMyData()
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h3 className="text-body font-semibold">Moje data</h3>
        <p className="text-sm text-muted-foreground">
          Profil, akce, skupiny, hodnocení, přátelé a upozornění v jednom souboru JSON.
        </p>
        <Button
          variant="outline"
          className="self-start"
          disabled={download.isPending}
          onClick={() =>
            download.mutate(undefined, {
              onError: (error) => toast.error(error.message),
            })
          }
        >
          {download.isPending ? <Loader2 className="animate-spin" /> : <Download />}
          Stáhnout moje data
        </Button>
        {/* what is done with the data and the rules, here where people come for their data (QA-A443) */}
        <LegalLinks />
      </div>
      <div className="flex flex-col gap-3">
        <h3 className="text-body font-semibold">Smazání účtu</h3>
        <p className="text-sm text-muted-foreground">
          Smaže profil a přihlášení. Proběhlé akce a hodnocení zůstanou pod jménem „Smazaný
          uživatel“.
        </p>
        {summary.error ? (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3"
          >
            <p className="text-sm text-destructive">
              Údaje o účtu se nepodařilo načíst. Zkontroluj připojení a zkus to znovu.
            </p>
            <Button
              variant="outline"
              onClick={() => void summary.refetch()}
            >
              Zkusit znovu
            </Button>
          </div>
        ) : !summary.data ? (
          <p
            role="status"
            className="text-sm text-muted-foreground"
          >
            Načítám údaje o účtu…
          </p>
        ) : (
          <DeleteAccountDialog summary={summary.data} />
        )}
      </div>
    </div>
  )
}
