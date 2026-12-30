import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { MyGroupsQuery } from "@/features/groups/hooks/useMyGroups"

import { MyGroupsEmpty } from "./MyGroupsEmpty"
import { MyGroupsError } from "./MyGroupsError"
import { MyGroupsLoading } from "./MyGroupsLoading"
import { MyGroupsSection } from "./MyGroupsSection"

/**
 * Moje › Skupiny › Jsem členem (Figma C-04, C-04d; #304), as Přihlášen in Moje › Akce: my
 * requests waiting for an admin on top, with the same badge as a request for an event, then
 * the groups I am a member of. A card opens the group's page.
 */
export function MemberGroups({ groups: { sections, error, retry } }: { groups: MyGroupsQuery }) {
  if (error) return <MyGroupsError onRetry={retry} />
  if (!sections) return <MyGroupsLoading />

  const { pending, joined, running } = sections
  return (
    <div className="flex flex-col gap-6">
      {pending.length + joined.length === 0 && running.length > 0 ? (
        // an admin is in their groups too, only not as a plain member: the truth, and where they
        // are (QA-A133)
        <MyGroupsEmpty>
          <p>
            Jako člen tu nemáš žádnou skupinu. Ty, které spravuješ ({running.length}), najdeš ve
            Spravuju.
          </p>
          <Button
            asChild
            variant="outline"
          >
            <Link
              to={ROUTES.myGroups}
              search={{ tab: "spravuju" }}
            >
              Spravuju
            </Link>
          </Button>
        </MyGroupsEmpty>
      ) : pending.length + joined.length === 0 ? (
        <MyGroupsEmpty>
          <p>Zatím nejsi v žádné skupině. Najdi partu, se kterou se budete potkávat pravidelně.</p>
          <Button
            asChild
            variant="outline"
          >
            <Link to={ROUTES.groups}>Projít všechny skupiny</Link>
          </Button>
        </MyGroupsEmpty>
      ) : null}
      <MyGroupsSection
        title="Čeká na schválení"
        groups={pending}
      />
      {/* „Potvrzené“ as in Moje › Akce › Přihlášen: the chip „Jsem členem“ counts both
          sections, a section of the same name made it look like it promised more (#469) */}
      <MyGroupsSection
        title="Potvrzené"
        groups={joined}
      />
    </div>
  )
}
