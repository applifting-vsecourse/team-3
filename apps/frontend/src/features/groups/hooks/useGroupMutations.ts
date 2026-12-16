import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api, apiErrorCode } from "@/lib/api-client"
import { sendImageChange, type ImageChange } from "@/lib/image"
import { EVENTS_ROOT } from "@/lib/query-roots"

import {
  announcementSchema,
  groupDetailSchema,
  type AnnouncementInput,
  type GroupInput,
} from "@/features/groups/api/groupSchemas"
import { groupKeys } from "@/features/groups/api/groupsQueryOptions"

const groupImagePath = (id: string) => `groups/${encodeURIComponent(id)}/image`

/**
 * POST /api/groups; the signed-in founder becomes the group's admin. A photo
 * picked in the form (#77) is uploaded after it: the group exists already
 * when that fails, so the failure comes back as `imageError`, not as the
 * form's error — sending the form again would found it twice.
 */
export function useCreateGroup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ input, image }: { input: GroupInput; image?: File | null }) => {
      const group = groupDetailSchema.parse(await api.post("groups", { json: input }).json())
      if (!image) return { group, imageError: null }
      try {
        const withPhoto = groupDetailSchema.parse(
          await sendImageChange(groupImagePath(group.id), { kind: "set", file: image }),
        )
        return { group: withPhoto, imageError: null }
      } catch (error) {
        return { group, imageError: error instanceof Error ? error.message : String(error) }
      }
    },
    onSuccess: ({ group }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: groupKeys.detail(group.id) }),
        queryClient.invalidateQueries({ queryKey: groupKeys.lists() }),
      ]),
  })
}

/**
 * PATCH /api/groups/:id, then the photo's change (#77); the API answers 403 to
 * anyone but an admin. When the photo fails, the other changes are saved
 * already: the edit succeeds with `imageError`, so the page says both.
 */
export function useUpdateGroup(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      input,
      image = { kind: "keep" },
      expectedUpdatedAt,
    }: {
      input: GroupInput
      image?: ImageChange
      /** The detail's `updatedAt` the form opened with (QA-A434): 409 when another admin saved since. */
      expectedUpdatedAt?: Date
    }) => {
      const updated = groupDetailSchema.parse(
        await api
          .patch(`groups/${id}`, {
            json: { ...input, expectedUpdatedAt: expectedUpdatedAt?.toISOString() },
          })
          .json(),
      )
      try {
        const answer = await sendImageChange(groupImagePath(id), image)
        return {
          group: answer === null ? updated : groupDetailSchema.parse(answer),
          imageError: null,
        }
      } catch (error) {
        return {
          group: updated,
          imageError: error instanceof Error ? error.message : String(error),
        }
      }
    },
    onSuccess: ({ group }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: groupKeys.detail(group.id) }),
        queryClient.invalidateQueries({ queryKey: groupKeys.lists() }),
      ]),
  })
}

/**
 * „Nenabíráme nové členy“ (#606): PATCH of that one field, saved at once. The
 * answer goes straight into the cached group, so the new event's form opened
 * next already starts from it; the catalog and the landing page refetch.
 */
export function useSetRecruitingPaused(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (isPaused: boolean) =>
      groupDetailSchema.parse(
        await api.patch(`groups/${groupId}`, { json: { recruitingPaused: isPaused } }).json(),
      ),
    onSuccess: (group) => {
      queryClient.setQueriesData(
        { queryKey: [...groupKeys.detail(groupId), "viewer"] },
        () => group,
      )
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) }),
        queryClient.invalidateQueries({ queryKey: groupKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: HOME_KEY }),
      ])
    },
  })
}

/**
 * Membership changes move the group's counts and the viewer's state, so the
 * detail (with its members) and the lists refetch.
 */
/**
 * The landing page's sections — „Tyhle skupiny rozšiřují partu“ leaves out the groups
 * the user is in or waits for. The events feature's `homeKeys.all()`, which a feature can't
 * import from another.
 */
const HOME_KEY = [...EVENTS_ROOT, "list", "home"] as const
/**
 * „Podobné akce“ under an event's detail add the members-only events of the viewer's
 * groups: the events feature's `eventKeys.similar`, which a feature can't import either.
 */
const SIMILAR_EVENTS_KEY = [...EVENTS_ROOT, "list", "similar"] as const

/**
 * The notifications feature's `notificationKeys.all()` (a feature can't import from another): a
 * request decided, an applicant blocked or the admin handed over no longer waits on the bell
 * (#596) — also after a refusal, when another admin decided it meanwhile.
 */
const NOTIFICATIONS_KEY = ["notifications"] as const

function useMembershipMutation<Variables = void>(
  groupId: string,
  request: (variables: Variables) => Promise<unknown>,
  eventsKeys: readonly (readonly string[])[] = [HOME_KEY],
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: request,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) }),
        queryClient.invalidateQueries({ queryKey: groupKeys.lists() }),
        ...eventsKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
        queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
      ]),
  })
}

/**
 * „Přidat se“ (public: a member at once) or „Požádat o členství“ (closed: a
 * request, which may carry a message for the admins, #175). A new member gets the group's
 * members-only events in „Podobné akce“ (#351).
 */
export const useJoinGroup = (groupId: string) =>
  useMembershipMutation(
    groupId,
    (message?: string | null) =>
      api.post(`groups/${groupId}/join`, { json: message ? { message } : {} }).json(),
    [HOME_KEY, SIMILAR_EVENTS_KEY],
  )

/**
 * „Odejít ze skupiny“; the last admin gets LAST_ADMIN. The places on the
 * group's upcoming members-only events go with it (#266), so every event
 * query goes stale, Moje akce › Přihlášen too (`EVENTS_ROOT`, as deactivating).
 */
export const useLeaveGroup = (groupId: string) =>
  useMembershipMutation(groupId, () => api.post(`groups/${groupId}/leave`), [EVENTS_ROOT])

/** An admin approves or rejects a request (D-07); rejecting removes it. */
export const useDecideRequest = (groupId: string) =>
  useMembershipMutation(
    groupId,
    ({ userId, decision }: { userId: string; decision: "approve" | "reject" }) =>
      api.post(`groups/${groupId}/requests/${userId}/${decision}`),
  )

/**
 * „Předat správcovství“ (#466): the member becomes the group's admin and the viewer a member,
 * who may then leave. The group's detail (the viewer's role) refetches; its members don't,
 * as after deactivating: the viewer is no admin any more, so the API would answer 403 and the
 * management would show „Zkontroluj připojení“ for a hand-over that went through (QA-A331).
 */
export function useTransferAdmin(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) =>
      api.post(`groups/${groupId}/members/${encodeURIComponent(userId)}/admin`),
    // handed over: the former admin may no longer read the members (QA-A331), so not those;
    // refused (they left meanwhile): still the admin, the members are read again, so the one who
    // left isn't offered again (QA-A344)
    onSettled: (_data, error) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: groupKeys.detail(groupId),
          predicate: (query) => error !== null || query.queryKey[3] !== "members",
        }),
        queryClient.invalidateQueries({ queryKey: groupKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: HOME_KEY }),
      ]),
  })
}

/**
 * „Odebrat ze skupiny“ and „Zablokovat“ (#63): a member — or for a block an applicant too —
 * leaves the group, and with it places on its upcoming events (members-only ones; for a block
 * all of them), so the events' occupancy changes: every event query goes stale.
 */
export const useRemoveMember = (groupId: string) =>
  useMembershipMutation(
    groupId,
    ({ userId, action }: { userId: string; action: "remove" | "block" }) =>
      api.post(`groups/${groupId}/members/${encodeURIComponent(userId)}/${action}`),
    [EVENTS_ROOT],
  )

/** „Odblokovat“ (#63): the user may join or ask again; nothing else changes. */
export const useUnblockMember = (groupId: string) =>
  useMembershipMutation(groupId, (userId: string) =>
    api.post(`groups/${groupId}/members/${encodeURIComponent(userId)}/unblock`),
  )

/**
 * „Deaktivovat skupinu“ (B-051): only an admin; the group becomes read-only
 * and its upcoming events are cancelled (#70), so every event query goes
 * stale too. `EVENTS_ROOT` is the events feature's `eventKeys.all()`, which a
 * feature can't import from another. The members are left out: a deactivated
 * group has no management, and refetching them on the page being left only
 * got a 409 GROUP_INACTIVE (#304).
 */
export function useDeactivateGroup(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api.post(`groups/${groupId}/deactivate`),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: groupKeys.detail(groupId),
          predicate: (query) => query.queryKey[3] !== "members",
        }),
        queryClient.invalidateQueries({ queryKey: groupKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: EVENTS_ROOT }),
      ]),
  })
}

/**
 * „Napsat členům“ (#194, Figma D-08): only an admin; the members get it by
 * e-mail. The group's announcements refetch, with what is left of today's limit.
 */
export function useSendAnnouncement(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: AnnouncementInput) =>
      announcementSchema.parse(
        await api.post(`groups/${groupId}/announcements`, { json: input }).json(),
      ),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: [...groupKeys.detail(groupId), "announcements"],
      }),
    // refused because another admin deactivated the group meanwhile: the detail says so (QA-A182);
    // not its members, which a deactivated group answers with 409, as `useDeactivateGroup` (#304)
    onError: (error) => {
      if (apiErrorCode(error) === "GROUP_INACTIVE") {
        void queryClient.invalidateQueries({
          queryKey: groupKeys.detail(groupId),
          predicate: (query) => query.queryKey[3] !== "members",
        })
      }
    },
  })
}
