import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"

import { AppHeader } from "@/app/AppHeader"
import { Seo } from "@/components/Seo"
import { useLocality } from "@/hooks/useLocality"
import { SLUG } from "@/lib/catalog/slug"

import { useSession } from "@/features/auth/hooks/useSession"
import { LandingView, pageLocalitySlug } from "@/features/events/components/home/LandingView"
import { NextEvents } from "@/features/events/components/home/NextEvents"
import { RecruitingGroups } from "@/features/groups/components/list/RecruitingGroups"
import { PartnersNearby } from "@/features/partners/components/PartnersNearby"

/**
 * `?lokalita=praha-3`: the sections for that locality (#182). Without it the visitor's default
 * (#55): a locality picked earlier in this browser, else the profile's home locality, else a
 * guess from the IP, else all of Czechia. A malformed value is dropped (`.catch`).
 */
const landingSearchSchema = z.object({
  lokalita: z.string().regex(SLUG).optional().catch(undefined),
})

export const Route = createFileRoute("/")({
  component: LandingPage,
  validateSearch: landingSearchSchema,
})

function LandingPage() {
  const { user, isPending } = useSession()
  const { lokalita } = Route.useSearch()
  const locality = useLocality(lokalita, isPending ? undefined : (user?.id ?? null))
  const navigate = Route.useNavigate()
  // the chip's pick and reset replace `?lokalita=` of a shared link: it would win over them
  const dropUrlLocality = () =>
    void navigate({ search: (prev) => ({ ...prev, lokalita: undefined }), replace: true })

  return (
    <>
      <Seo />
      <AppHeader />
      {/* Wait for the session and the default locality, so a signed-in user never sees the
          invitation flash and the sections never swap from one locality to another. */}
      <LandingView
        isSignedIn={isPending || locality.slug === undefined ? undefined : Boolean(user)}
        viewerId={user?.id ?? null}
        localitySlug={pageLocalitySlug(locality)}
        localityControl={{
          state: locality,
          onChange: (slug) => {
            locality.pick(slug)
            dropUrlLocality()
          },
          onReset: () => {
            locality.forget()
            dropUrlLocality()
          },
        }}
        partnersSection={user ? <PartnersNearby viewerId={user.id} /> : null}
        nextEventsSection={user ? <NextEvents viewerId={user.id} /> : null}
        renderGroups={(groups, groupsLokalita) => (
          <RecruitingGroups
            groups={groups}
            lokalita={groupsLokalita}
          />
        )}
      />
    </>
  )
}
