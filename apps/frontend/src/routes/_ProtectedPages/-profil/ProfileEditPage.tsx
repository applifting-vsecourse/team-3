import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { ConfirmLeaveDialog } from "@/components/ConfirmLeaveDialog/ConfirmLeaveDialog"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { useConfirmLeave } from "@/hooks/useConfirmLeave"
import { PAGE_WITH_NAV } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { profileQueryOptions } from "@/features/profile/api/profileQueryOptions"
import type { InterestChoice } from "@/features/profile/components/InterestsField"
import { PartnerVisibilitySwitch } from "@/features/profile/components/PartnerVisibilitySwitch"
import { ProfileForm } from "@/features/profile/components/ProfileForm"
import { ProfileError, ProfileLoading } from "@/features/profile/components/ProfileState"
import type { SaveProfile } from "@/features/profile/hooks/useSaveOnceReady"

import { PROFILE_CRUMBS } from "./profileCrumbs"

type ProfileEditPageProps = {
  viewerId: string
  /** Zájmy: the onboarding's picker by category (the route puts it in, PO 26. 11.). */
  interestChoice: (choice: InterestChoice) => ReactNode
  /** After saving: what else shows the name, the interests or Najdi parťáka refreshes. */
  onSaved: () => Promise<void>
}

/**
 * /profil/upravit (Figma B-06, B-06d): Údaje — what others see — under the band with the way
 * back to the profile. The account (password, e-mail, data) moved to Nastavení (Verča 5. 12.).
 */
export function ProfileEditPage({ viewerId, interestChoice, onSaved }: ProfileEditPageProps) {
  const query = useQuery(profileQueryOptions(viewerId))
  // changed and not saved: leaving asks first (QA-A038); a save resets the form
  const [isDirty, setIsDirty] = useState(false)
  const leaveGuard = useConfirmLeave(isDirty)
  const saveRef = useRef<SaveProfile>(null)
  useLayoutEffect(() => {
    if (leaveGuard.isAsking) saveRef.current?.onAsk()
  }, [leaveGuard.isAsking])
  return (
    <>
      <Seo title="Upravit profil" />
      <ConfirmLeaveDialog
        guard={leaveGuard}
        description="Chceš si změny profilu před odchodem uložit?"
        onSave={async () => (await saveRef.current?.save()) ?? false}
      />
      <PageBand
        title="Upravit profil"
        description="Jak tě uvidí ostatní."
        back={{ to: ROUTES.profile, fallbackLabel: "Můj profil", label: "Můj profil" }}
        breadcrumbs={PROFILE_CRUMBS}
        // a form: on a phone one bar with the arrow and the title (Figma Header/Sub)
        isCompactOnMobile
      />
      <div className={cn(PAGE_WITH_NAV, "gap-6")}>
        {/* older e-mails link „Nastavení e-mailů“ here: say where they are now (QA-A134) */}
        <p className="text-sm text-muted-foreground">
          E-maily, heslo a smazání účtu najdeš v{" "}
          <Link
            to={ROUTES.settings}
            className="font-medium text-foreground underline underline-offset-4"
          >
            Nastavení
          </Link>
          .
        </p>
        {query.error ? (
          <ProfileError retry={() => void query.refetch()} />
        ) : !query.data ? (
          <ProfileLoading />
        ) : (
          <Column title="Údaje">
            <ProfileForm
              profile={query.data}
              onDirtyChange={setIsDirty}
              saveRef={saveRef}
              backToProfile={<Link to={ROUTES.profile}>Zpět na profil</Link>}
              onSaved={onSaved}
              interestChoice={interestChoice}
            />
            {/* under „Uložit změny“ (PO 29. 11.) */}
            <div className="max-w-2xl">
              <PartnerVisibilitySwitch
                profile={query.data}
                onSaved={onSaved}
              />
            </div>
          </Column>
        )}
      </div>
    </>
  )
}

function Column({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-6"
    >
      <h2
        id={headingId}
        className="type-feature"
      >
        {title}
      </h2>
      {children}
    </section>
  )
}
