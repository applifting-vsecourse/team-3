import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { toast } from "sonner"

import { ConfirmLeaveDialog } from "@/components/ConfirmLeaveDialog/ConfirmLeaveDialog"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { useCatalog } from "@/hooks/useCatalog"
import { useConfirmLeave } from "@/hooks/useConfirmLeave"
import { useOpenedVersion } from "@/hooks/useOpenedVersion"
import { imageUrl, type ImageChange } from "@/lib/image"
import { FORM, PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { useSession } from "@/features/auth/hooks/useSession"
import type { GroupInput } from "@/features/groups/api/groupSchemas"
import { groupQueryOptions } from "@/features/groups/api/groupsQueryOptions"
import { CatalogState } from "@/features/groups/components/form/CatalogState"
import { GroupForm } from "@/features/groups/components/form/GroupForm"
import { MakePublicDialog } from "@/features/groups/components/form/MakePublicDialog"
import { AdminOnlyNotice } from "@/features/groups/components/management/AdminOnlyNotice"
import { InactiveGroupNotice } from "@/features/groups/components/profile/InactiveGroupNotice"
import { useFreshRequestCount } from "@/features/groups/hooks/useFreshRequestCount"
import { useUpdateGroup } from "@/features/groups/hooks/useGroupMutations"
import { useOpenSavedGroup } from "@/features/groups/hooks/useOpenSavedGroup"
import { groupEditCrumbs, groupPageCrumbs } from "@/features/groups/lib/groupCrumbs"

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
  // something typed and not saved: leaving asks first, also after a failed save (QA-A038)
  const [isDirty, setIsDirty] = useState(false)
  const leaveGuard = useConfirmLeave(isDirty && !updateGroup.isPending)
  const group = groupQuery.data
  const isAdmin =
    group?.viewerMembership?.role === "admin" && group.viewerMembership.status === "active"
  // a closed group made public lets its waiting requests in: how many, to say so first (QA-A094),
  // counted at the save (QA-A318)
  const freshRequestCount = useFreshRequestCount(groupId)
  const [isCounting, setIsCounting] = useState(false)
  const [toConfirm, setToConfirm] = useState<{
    input: GroupInput
    image: ImageChange
    requestCount: number | null
  } | null>(null)
  // the version the form opened with, not the one a refetch brings (review #704)
  const version = useOpenedVersion(group?.updatedAt)
  const save = (input: GroupInput, image: ImageChange) =>
    updateGroup.mutate(
      // another admin's newer save isn't silently undone (QA-A434)
      { input, image, expectedUpdatedAt: version.opened },
      {
        onSuccess: ({ imageError }) => {
          // saved: the next save goes over this version
          version.renew()
          if (imageError) {
            // the rest is saved; the picked photo stays in the form with why at its field
            // (QA-A196)
            toast.error("Změny jsou uložené, fotka ale ne.")
            return
          }
          toast.success("Změny jsou uložené")
          openSavedGroup(groupId)
        },
      },
    )

  return (
    <>
      <Seo title="Upravit skupinu" />
      <ConfirmLeaveDialog
        guard={leaveGuard}
        description="Neuložené změny skupiny se ztratí."
      />
      <PageBand
        title="Upravit skupinu"
        description={group?.name}
        back={{
          to: "/skupiny/$groupId/sprava",
          params: { groupId },
          fallbackLabel: "Správa skupiny",
        }}
        // the management opens only to an admin of an active group
        breadcrumbs={
          isAdmin && group.status === "active" ? groupEditCrumbs(group) : groupPageCrumbs(group)
        }
        isCompactOnMobile
      />
      <div className={cn(PAGE, "gap-4")}>
        <div className={FORM}>
          {group !== undefined && group.status !== "active" ? (
            <InactiveGroupNotice />
          ) : catalog && group && !isAdmin ? (
            <AdminOnlyNotice groupId={groupId} />
          ) : catalog && group ? (
            <GroupForm
              onDirtyChange={setIsDirty}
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
              isSubmitting={updateGroup.isPending || isCounting}
              errorMessage={updateGroup.error?.message}
              imageRefusal={updateGroup.data?.imageError ? updateGroup.data : null}
              onSubmit={async (input, image) => {
                if (group.type === "closed" && input.type === "public") {
                  setIsCounting(true)
                  const requestCount = await freshRequestCount()
                  setIsCounting(false)
                  if (requestCount !== 0) {
                    setToConfirm({ input, image, requestCount })
                    return
                  }
                }
                save(input, image)
              }}
            />
          ) : (
            <CatalogState queries={[...queries, groupQuery]} />
          )}
          <MakePublicDialog
            requestCount={toConfirm?.requestCount ?? null}
            isOpen={toConfirm !== null}
            onCancel={() => setToConfirm(null)}
            onConfirm={() => {
              if (toConfirm) save(toConfirm.input, toConfirm.image)
              setToConfirm(null)
            }}
          />
        </div>
      </div>
    </>
  )
}
