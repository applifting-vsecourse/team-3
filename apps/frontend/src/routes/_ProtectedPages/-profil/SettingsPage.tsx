import { useId, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"

import { ROUTES } from "@/app/routes"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { PAGE_WITH_NAV } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { profileQueryOptions } from "@/features/profile/api/profileQueryOptions"
import type { SelfProfile } from "@/features/profile/api/profileSchemas"
import { ProfileError, ProfileLoading } from "@/features/profile/components/ProfileState"

import { PROFILE_CRUMBS } from "./profileCrumbs"

/**
 * /profil/nastaveni (Verča 5. 12.): the account apart from the profile, as GitHub, Strava and
 * Instagram have it — the profile is what others see, Nastavení how I sign in and what I get.
 * Účet and „E-maily a data“ side by side on desktop, one under the other on a phone, so
 * deleting the account is the last thing on the page.
 */
export function SettingsPage({
  viewerId,
  accountContent,
  otherContent,
}: {
  viewerId: string
  /** Účet: the sign-in details and the password and e-mail forms, from the auth feature. */
  accountContent: (profile: SelfProfile) => ReactNode
  /** E-maily, my data and deleting the account (the route puts them in). */
  otherContent: ReactNode
}) {
  const query = useQuery(profileQueryOptions(viewerId))
  return (
    <>
      <Seo title="Nastavení" />
      <PageBand
        title="Nastavení"
        description="Jak se přihlašuješ, co ti posíláme a tvoje data."
        back={{ to: ROUTES.profile, fallbackLabel: "Můj profil", label: "Můj profil" }}
        breadcrumbs={PROFILE_CRUMBS}
        isCompactOnMobile
      />
      <div className={cn(PAGE_WITH_NAV, "gap-6")}>
        {/* only Účet needs the profile; e-mails, the data and deleting the account load on
            their own, so a failed profile doesn't hide them (QA-A137) */}
        <div className="grid gap-12 md:grid-cols-2 md:gap-16">
          <Column title="Účet">
            {query.error ? (
              <ProfileError retry={() => void query.refetch()} />
            ) : !query.data ? (
              <ProfileLoading />
            ) : (
              accountContent(query.data)
            )}
          </Column>
          <Column title="E-maily a data">{otherContent}</Column>
        </div>
      </div>
    </>
  )
}

function Column({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-8"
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
