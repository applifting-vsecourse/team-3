import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { BandButton } from "@/components/PageBand/BandButton"
import { PageBand } from "@/components/PageBand/PageBand"

/**
 * A friend's invite link whose lookup failed for someone signed in (offline, too many lookups;
 * QA-A217): it stays on the link and says so, with „Zkusit znovu“, instead of quietly landing
 * on the events without the friend's profile.
 */
export function InviteLookupFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="flex-1">
      <PageBand
        title="Pozvánku se nepodařilo načíst"
        description="Zkontroluj připojení, nebo to zkus za chvíli znovu. Pak tě odkaz dovede na profil toho, kdo tě zve."
      >
        <div className="flex flex-wrap gap-3 pt-1">
          <BandButton onClick={onRetry}>Zkusit znovu</BandButton>
          <BandButton
            asChild
            variant="outline"
          >
            <Link to={ROUTES.events}>Procházet akce</Link>
          </BandButton>
        </div>
      </PageBand>
    </main>
  )
}
