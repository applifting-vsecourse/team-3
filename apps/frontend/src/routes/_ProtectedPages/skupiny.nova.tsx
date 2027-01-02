import { useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { ConfirmLeaveDialog } from "@/components/ConfirmLeaveDialog/ConfirmLeaveDialog"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { useCatalog } from "@/hooks/useCatalog"
import { useConfirmLeave } from "@/hooks/useConfirmLeave"
import { FORM, PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { CatalogState } from "@/features/groups/components/form/CatalogState"
import { GroupForm } from "@/features/groups/components/form/GroupForm"
import { useCreateGroup } from "@/features/groups/hooks/useGroupMutations"
import { useOpenSavedGroup } from "@/features/groups/hooks/useOpenSavedGroup"
import { GROUPS_CRUMBS } from "@/features/groups/lib/groupCrumbs"
import { newGroupPrefill, newGroupSearchSchema } from "@/features/groups/lib/newGroupSearch"

export const Route = createFileRoute("/_ProtectedPages/skupiny/nova")({
  component: NewGroupPage,
  validateSearch: newGroupSearchSchema,
})

/**
 * Figma D-06, D-06d. Any signed-in user; the founder becomes the group's admin. An empty
 * list's „Založit skupinu“ fills in its activity and locality (A-07e).
 */
function NewGroupPage() {
  const search = Route.useSearch()
  const openSavedGroup = useOpenSavedGroup()
  const { catalog, queries } = useCatalog()
  const createGroup = useCreateGroup()
  // something typed and not saved: leaving asks first, also after a failed save (QA-A038)
  const [isDirty, setIsDirty] = useState(false)
  const leaveGuard = useConfirmLeave(isDirty && !createGroup.isPending)

  return (
    <>
      <Seo title="Nová skupina" />
      <ConfirmLeaveDialog
        guard={leaveGuard}
        description="Rozepsaná skupina se ztratí."
      />
      <PageBand
        title="Nová skupina"
        description={"Parta, která se schází pravidelně. Stačí název, aktivita a lokalita."}
        back={{ to: ROUTES.groups, fallbackLabel: "Skupiny", label: "Skupiny" }}
        breadcrumbs={GROUPS_CRUMBS}
        isCompactOnMobile
      />
      <div className={cn(PAGE, "gap-4")}>
        <div className={FORM}>
          {catalog ? (
            <GroupForm
              onDirtyChange={setIsDirty}
              catalog={catalog}
              initialValues={newGroupPrefill(search, catalog)}
              submitLabel="Založit skupinu"
              note="Skupinu budeš spravovat ty."
              isSubmitting={createGroup.isPending}
              errorMessage={createGroup.error?.message}
              onSubmit={(input, image) =>
                createGroup.mutate(
                  { input, image: image.kind === "set" ? image.file : null },
                  {
                    onSuccess: ({ group, imageError }) => {
                      toast.success("Skupina je založená")
                      if (imageError) {
                        toast.error(
                          `Fotka se nenahrála. ${imageError} Přidat ji můžeš v úpravě skupiny.`,
                          { duration: 10_000 },
                        )
                      }
                      openSavedGroup(group.id)
                    },
                  },
                )
              }
            />
          ) : (
            <CatalogState queries={queries} />
          )}
        </div>
      </div>
    </>
  )
}
