import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { toast } from "sonner"

import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { useCatalog } from "@/hooks/useCatalog"
import { imageUrl } from "@/lib/image"
import { FORM, PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { useSession } from "@/features/auth/hooks/useSession"
import { groupQueryOptions } from "@/features/groups/api/groupsQueryOptions"
import { AdminOnlyNotice } from "@/features/groups/components/AdminOnlyNotice"
import { CatalogState } from "@/features/groups/components/CatalogState"
import { GroupForm } from "@/features/groups/components/GroupForm"
import { InactiveGroupNotice } from "@/features/groups/components/InactiveGroupNotice"
import { useUpdateGroup } from "@/features/groups/hooks/useGroupMutations"
import { useOpenSavedGroup } from "@/features/groups/hooks/useOpenSavedGroup"

export const Route = createFileRoute("/_ProtectedPages/skupiny/$groupId/upravit")({
  component: EditGroupPage,
})

/**
 * D-07 › Upravit skupinu: the same form as founding (D-06, D-06d), every field can
 * change. Only an admin; the API answers 403 to anyone else as well.
 */
function EditGroupPage() {
  const { groupId } = Route.useParams()
  const openSavedGroup = useOpenSavedGroup()
  const session = useSession()
  const user = session.user
  // undefined while the session loads; a failed check counts as a visitor
  const viewerId = session.isPending ? undefined : (user?.id ?? null)
  const { catalog, queries } = useCatalog()
  const groupQuery = useQuery(groupQueryOptions(groupId, viewerId))
  const updateGroup = useUpdateGroup(groupId)
  const group = groupQuery.data
  const isAdmin =
    group?.viewerMembership?.role === "admin" && group.viewerMembership.status === "active"

  return (
    <>
      <Seo title="Upravit skupinu" />
      <PageBand
        title="Upravit skupinu"
        description={group?.name}
        back={{
          to: "/skupiny/$groupId/sprava",
          params: { groupId },
          fallbackLabel: "Správa skupiny",
        }}
        isCompactOnMobile
      />
      <div className={cn(PAGE, "gap-4")}>
        <div className={FORM}>
          {group?.status === "inactive" ? (
            <InactiveGroupNotice />
          ) : catalog && group && !isAdmin ? (
            <AdminOnlyNotice groupId={groupId} />
          ) : catalog && group ? (
            <GroupForm
              catalog={catalog}
              initialValues={{
                name: group.name,
                description: group.description,
                activityId: group.activity.id,
                localityId: group.locality.id,
                type: group.type,
              }}
              initialImageSrc={group.imageKey ? imageUrl(group.imageKey) : null}
              submitLabel="Uložit změny"
              isSubmitting={updateGroup.isPending}
              errorMessage={updateGroup.error?.message}
              onSubmit={(input, image) =>
                updateGroup.mutate(
                  // another admin's newer save isn't silently undone (QA-A434)
                  { input, image, expectedUpdatedAt: group.updatedAt },
                  {
                    onSuccess: ({ imageError }) => {
                      if (imageError) {
                        // the rest is saved; the picked photo stays in the form to try again
                        toast.error(`Změny jsou uložené, fotka ale ne. ${imageError}`, {
                          duration: 10_000,
                        })
                        return
                      }
                      toast.success("Změny jsou uložené")
                      openSavedGroup(groupId)
                    },
                  },
                )
              }
            />
          ) : (
            <CatalogState queries={[...queries, groupQuery]} />
          )}
        </div>
      </div>
    </>
  )
}
