import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { EmptyState } from "@/components/EmptyState/EmptyState"
import { Button } from "@/components/ui/button"

import type { MyGroupsQuery } from "@/features/groups/hooks/useMyGroups"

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
        <EmptyState
          title="Jako člen tu nemáš žádnou skupinu"
          action={
            <Button
              asChild
              variant="outline"
              className="min-h-11"
            >
              <Link
                to={ROUTES.myGroups}
                search={{ tab: "spravuju" }}
              >
                Spravuju
              </Link>
            </Button>
          }
        >
          Ty, které spravuješ ({running.length}), najdeš ve Spravuju.
        </EmptyState>
      ) : pending.length + joined.length === 0 ? (
        <EmptyState
          title="Zatím nejsi v žádné skupině"
          action={
            <Button
              asChild
              variant="outline"
              className="min-h-11"
            >
              <Link to={ROUTES.groups}>Projít všechny skupiny</Link>
            </Button>
          }
        >
          Najdi partu, se kterou se budete potkávat pravidelně.
        </EmptyState>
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
