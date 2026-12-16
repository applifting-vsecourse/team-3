import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query"

import { api, HTTPError } from "@/lib/api-client"
import { imageUrl, type ImageChange } from "@/lib/image"
import { EVENTS_ROOT } from "@/lib/query-roots"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { useEventDetail } from "@/features/events/hooks/useEventDetail"
import {
  canOrganizeFor,
  copiedPhotoType,
  COPY_FAILED,
  COPY_REFUSED,
  copyGroupSchema,
  eventCopyNote,
  eventCopyValues,
  type CopyFallback,
} from "@/features/events/lib/eventCopy"
import { isEventOver } from "@/features/events/lib/formatEvent"

export const PHOTO_FAILED = "Fotku z původní akce se nepodařilo zkopírovat."

/**
 * The old event's own photo as a file, to upload to the copy: the API keeps it per event. Not
 * under the events' key, so refreshing events doesn't download it again.
 */
const copiedPhotoQueryOptions = (imageKey: string) =>
  queryOptions({
    queryKey: ["copied-photo", imageKey] as const,
    queryFn: async () => {
      const blob = await api.get(`images/${encodeURIComponent(imageKey)}`).blob()
      const type = copiedPhotoType(blob.type, imageKey)
      return new File([blob], `foto.${type.split("/")[1]}`, { type })
    },
    staleTime: Infinity,
  })

/** Whether the viewer still runs the old event's group. */
const copyGroupQueryOptions = (groupId: string, viewerId: string | null | undefined) =>
  queryOptions({
    queryKey: [...EVENTS_ROOT, "copy-group", groupId, viewerId ?? null] as const,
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
  const fallback: CopyFallback | null =
    sourceGroupId === undefined || !isGroupKnown || groupToOpen !== undefined
      ? null
      : groupQuery.data !== undefined && groupQuery.data.status !== "active"
        ? "inactive"
        : "notAdmin"
  const copied = event && isGroupKnown && !groupToOpen ? event : undefined
  const photo = useCopiedPhoto(copied?.imageKey ?? null)

  // answered, whatever the answer: a members-only refusal is neither `event` nor `error`
  const isLoaded = !detail.isPending
  // not the viewer's to copy: one they can't manage, or the API's 401 / 403 / 404 for it
  const isRefused =
    (detail.event !== undefined && !detail.event.canManage) ||
    detail.isNotFound ||
    detail.isSignInRequired ||
    detail.membersOnlyGroupId !== undefined ||
    (detail.error instanceof HTTPError && detail.error.response.status === 403)
  const isPending = Boolean(copyId) && (!isLoaded || !isGroupKnown || groupToOpen !== undefined)
  // nothing until it is decided, so /akce/nova shows no note before handing on to the group's form
  const note =
    !copyId || isPending
      ? null
      : copied
        ? eventCopyNote(copied, fallback)
        : isRefused
          ? COPY_REFUSED
          : COPY_FAILED

  return {
    /** The form waits: it takes its starting values once. */
    isPending,
    groupToOpen,
    values: copied ? eventCopyValues(copied, groupId) : undefined,
    note,
    /** How many of the copied past event may hear of the new one (QA-A062); 0: no offer. */
    pastPeople: pastPeopleOf(copied, viewerId),
    ...photo,
  }
}

/**
 * QA-A062: who went to the copied event, once it is over, besides the viewer who runs the copy;
 * a cancelled one never took place, nobody went (the API refuses it too). Its people hear of a
 * next event only once, so after that there is nobody to tell (review #735).
 */
const pastPeopleOf = (event: EventDetail | undefined, viewerId: string | null | undefined) =>
  event?.participants &&
  event.status === "published" &&
  !event.hasNotifiedPast &&
  isEventOver(event, new Date())
    ? event.participants.filter(({ id }) => id !== viewerId).length
    : 0

/**
 * A copy's draft carried over by „Pořádá“ (#521 × #534): this form has no `?z=` (it would send
 * /akce/nova straight back to the group's form), so the photo the draft shows is downloaded here
 * again, from the event the draft was copied from, and its people from last time are counted
 * again (QA-A062). `isPending`: the form waits, as for a copy.
 */
export function useCarriedCopyPhoto(
  copyId: string | undefined,
  viewerId: string | null | undefined,
) {
  const detail = useEventDetail(copyId ?? "", copyId ? viewerId : undefined)
  const event = copyId && detail.event?.canManage ? detail.event : undefined
  return {
    isPending: Boolean(copyId) && detail.isPending,
    pastPeople: pastPeopleOf(event, viewerId),
    ...useCopiedPhoto(event?.imageKey ?? null),
  }
}

/** The copied event's photo: the form's starting image, and the file to upload when it stays. */
function useCopiedPhoto(imageKey: string | null) {
  const queryClient = useQueryClient()
  // fetched ahead, so „Zveřejnit“ doesn't wait for it
  useQuery({ ...copiedPhotoQueryOptions(imageKey ?? ""), enabled: imageKey !== null })
  return {
    imageSrc: imageKey ? imageUrl(imageKey) : null,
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
