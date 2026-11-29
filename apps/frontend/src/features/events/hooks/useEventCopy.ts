import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"
import { imageUrl, type ImageChange } from "@/lib/image"

import { useEventDetail } from "@/features/events/hooks/useEventDetail"
import {
  canOrganizeFor,
  COPY_FAILED,
  COPY_REFUSED,
  copyGroupSchema,
  eventCopyNote,
  eventCopyValues,
} from "@/features/events/lib/eventCopy"

const PHOTO_FAILED = "Fotku z původní akce se nepodařilo zkopírovat."

/** The old event's own photo as a file, to upload to the copy: the API keeps it per event. */
const copiedPhotoQueryOptions = (imageKey: string) =>
  queryOptions({
    queryKey: ["events", "copied-photo", imageKey] as const,
    queryFn: async () => {
      const blob = await api.get(`images/${encodeURIComponent(imageKey)}`).blob()
      const extension = blob.type.split("/")[1] ?? "jpg"
      return new File([blob], `foto.${extension}`, { type: blob.type })
    },
    staleTime: Infinity,
  })

/** Whether the viewer still runs the old event's group. */
const copyGroupQueryOptions = (groupId: string, viewerId: string | null | undefined) =>
  queryOptions({
    queryKey: ["events", "copy-group", groupId, viewerId ?? null] as const,
    queryFn: async () =>
      copyGroupSchema.parse(await api.get(`groups/${encodeURIComponent(groupId)}`).json()),
    enabled: groupId !== "" && viewerId !== undefined,
  })

/**
 * „Zopakovat akci“ (PO-11, #534) on the new-event form: the event in `?z=` as the form's starting
 * values. `groupId`: the group whose form this is, null for one's own event — which hands a
 * group's event on to the group's form (`groupToOpen`) while the viewer still runs that group,
 * and otherwise copies it as one's own, saying so. Nothing to copy: `values` undefined.
 */
export function useEventCopy(
  copyId: string | undefined,
  viewerId: string | null | undefined,
  groupId: string | null,
) {
  const queryClient = useQueryClient()
  const detail = useEventDetail(copyId ?? "", copyId ? viewerId : undefined)
  const event = copyId && detail.event?.canManage ? detail.event : undefined
  // on one's own form: may the copy stay the group's?
  const sourceGroupId = groupId === null ? event?.group?.id : undefined
  const groupQuery = useQuery(copyGroupQueryOptions(sourceGroupId ?? "", viewerId))
  const isGroupKnown = sourceGroupId === undefined || !groupQuery.isPending
  const groupToOpen =
    sourceGroupId !== undefined && groupQuery.data && canOrganizeFor(groupQuery.data)
      ? sourceGroupId
      : undefined
  const isOwnFallback = sourceGroupId !== undefined && isGroupKnown && groupToOpen === undefined
  const copied = event && isGroupKnown && !groupToOpen ? event : undefined
  const imageKey = copied?.imageKey ?? null
  // fetched ahead, so „Zveřejnit“ doesn't wait for it
  useQuery({ ...copiedPhotoQueryOptions(imageKey ?? ""), enabled: imageKey !== null })

  // answered, whatever the answer: a members-only refusal is neither `event` nor `error`
  const isLoaded = !detail.isPending
  const note = !copyId
    ? null
    : copied
      ? eventCopyNote(copied, isOwnFallback)
      : detail.event && !detail.event.canManage
        ? COPY_REFUSED
        : isLoaded && !detail.event
          ? COPY_FAILED
          : null

  return {
    /** The form waits: it takes its starting values once. */
    isPending: Boolean(copyId) && (!isLoaded || !isGroupKnown || groupToOpen !== undefined),
    groupToOpen,
    values: copied ? eventCopyValues(copied, groupId) : undefined,
    imageSrc: imageKey ? imageUrl(imageKey) : null,
    note,
    /** The file to upload after creating the event: the copied photo when the form kept it. */
    imageFor: async (image: ImageChange): Promise<{ file: File | null; error: string | null }> => {
      if (image.kind === "set") return { file: image.file, error: null }
      if (image.kind === "remove" || !imageKey) return { file: null, error: null }
      try {
        return {
          file: await queryClient.fetchQuery(copiedPhotoQueryOptions(imageKey)),
          error: null,
        }
      } catch {
        return { file: null, error: PHOTO_FAILED }
      }
    },
  }
}
