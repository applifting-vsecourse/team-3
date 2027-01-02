import { useRef, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, useLocation } from "@tanstack/react-router"
import { toast } from "sonner"
import { z } from "zod"

import { AppHeader } from "@/app/AppHeader"
import { ROUTES } from "@/app/routes"
import { Seo } from "@/components/Seo"
import { HTTPError } from "@/lib/api-client"
import { personLabel } from "@/lib/person"
import { ratingSummaryLabel } from "@/lib/ratingSummary"

import { isSuperadmin } from "@/features/admin/api/adminApi"
import { BlockUserDialog } from "@/features/admin/components/BlockUserDialog"
import { useSession } from "@/features/auth/hooks/useSession"
import { redirectFrom } from "@/features/auth/lib/redirect"
import { CardSave } from "@/features/events/components/card/CardSave"
import { EventCard } from "@/features/events/components/card/EventCard"
import { PastEventCard } from "@/features/events/components/card/PastEventCard"
import { FriendshipAction } from "@/features/friends/components/FriendshipAction"
import { useRequestDecision } from "@/features/friends/hooks/useRequestDecision"
import { inviterQueryOptions } from "@/features/invites/api/invitesQueryOptions"
import { InviteProfileWall } from "@/features/invites/components/InviteProfileWall"
import { isInviteCode } from "@/features/invites/lib/invite"
import { notificationKeys } from "@/features/notifications/api/notificationsQueryOptions"
import { profileQueryOptions } from "@/features/profile/api/profileQueryOptions"
import { ReportDialog } from "@/features/reports/components/ReportDialog"
import { canReportRating, canReportUser } from "@/features/reports/lib/canReport"
import { publicProfileQueryOptions, publicUserKeys } from "@/features/users/api/publicProfile"
import { FriendRequestCard } from "@/features/users/components/FriendRequestCard"
import { PublicProfileView } from "@/features/users/components/PublicProfileView"

const publicUserSearchSchema = z.object({
  // the invite this visitor came through (#554, from /pozvanka/{kód}); anything else is dropped
  pozvanka: z.string().refine(isInviteCode).optional().catch(undefined),
})

export const Route = createFileRoute("/uzivatele/$userId")({
  component: PublicUserPage,
  validateSearch: publicUserSearchSchema,
  // another person is another page: no open tab, no decision on its way comes along
  remountDeps: ({ params }) => params,
})

function PublicUserPage() {
  const { userId } = Route.useParams()
  const { pozvanka } = Route.useSearch()
  const session = useSession()
  const location = useLocation()
  const queryClient = useQueryClient()
  // the viewer is in the key: the friendship and Kam jde are theirs (#307); none while the
  // session loads, so a signed-in viewer never sees a visitor's profile first
  const viewerId = session.user?.id ?? null
  const query = useQuery({
    ...publicProfileQueryOptions(userId, viewerId),
    enabled: !session.isPending,
  })
  const isNotFound = query.error instanceof HTTPError && query.error.response.status === 404
  const profile = query.data
  // a visitor through this person's own invite (#554): the blurred Kam jde with the way to sign
  // up. Only once we know they're signed out; a signed-in viewer gets the ordinary profile
  const isInvitedVisitor = Boolean(pozvanka) && !session.isPending && !session.user
  const invite = useQuery({
    ...inviterQueryOptions(pozvanka ?? ""),
    enabled: isInvitedVisitor,
  })
  // only this person's own invite, and only while it leads to them: someone else's code, a
  // replaced one (null) or a failed lookup leave the ordinary visitor's profile; while it
  // loads, the wall's placeholder
  const isWallShown =
    isInvitedVisitor &&
    !invite.isError &&
    invite.data !== null &&
    (invite.data === undefined || invite.data.id === userId)
  // PO 26. 11.: the superadmin blocks a user from their profile. The profile is gone after it
  // (404 even for the superadmin), so they go on to Správa › Akce a lidé, to the user's panel
  // with Odblokovat (#353).
  const navigate = Route.useNavigate()
  const canBlock = isSuperadmin(session.user) && viewerId !== userId
  // N46, #596 › Přátelé: the friendship is an icon beside the name; „Nahlásit uživatele“ goes in
  // its menu whenever it has one (my request waits, friends), else stays at the bottom
  const canReport = canReportUser(userId, session.user)
  const isReportInMenu =
    canReport && (profile?.friendship === "friends" || profile?.friendship === "outgoing")
  const [isReportOpen, setIsReportOpen] = useState(false)
  const friendshipIcon = useRef<HTMLButtonElement>(null)
  const refreshFriendship = () =>
    Promise.all([
      // the state and Kam jde change with the friendship
      queryClient.invalidateQueries({ queryKey: publicUserKeys.person(userId) }),
      // a decided request takes its upozornění along (#430)
      queryClient.invalidateQueries({ queryKey: notificationKeys.all() }),
    ])
  const isRequestWaiting = profile?.friendship === "incoming"
  // what we share needs the viewer's own interests; waited for, so the buttons never jump. Loaded
  // before a request waits: one that comes meanwhile must not put the page back to loading
  const own = useQuery({
    ...profileQueryOptions(viewerId ?? ""),
    enabled: viewerId !== null && viewerId !== userId,
  })
  const decision = useRequestDecision({
    userId,
    name: profile?.nickname ?? "",
    state: profile?.friendship,
    onChanged: refreshFriendship,
    nextFocusRef: friendshipIcon,
  })
  return (
    <>
      <Seo title={profile?.nickname ?? "Profil uživatele"} />
      <AppHeader />
      {/* the band and its H1 belong to main, as on every page */}
      <main className="flex flex-1 flex-col">
        <PublicProfileView
          profile={profile}
          isLoading={session.isPending || query.isPending || (isRequestWaiting && own.isPending)}
          isNotFound={isNotFound}
          error={query.error ?? undefined}
          onRetry={() => void query.refetch()}
          renderOrganizedEvent={(event) => (
            <CardSave event={event}>
              {(save) => (
                <PastEventCard
                  event={event}
                  // a visitor's own rating isn't part of the public profile: the event's average instead
                  detail={ratingSummaryLabel(event.rating)}
                  save={save}
                />
              )}
            </CardSave>
          )}
          bandAction={
            // a visitor who came through the invite has the wall's way to sign up instead
            profile && !(isWallShown && pozvanka) ? (
              <>
                <FriendshipAction
                  userId={userId}
                  name={profile.nickname}
                  state={profile.friendship}
                  signInFrom={redirectFrom(location)}
                  onChanged={refreshFriendship}
                  onReport={isReportInMenu ? () => setIsReportOpen(true) : undefined}
                  triggerRef={friendshipIcon}
                />
                {isReportInMenu ? (
                  <ReportDialog
                    targetType="user"
                    targetId={userId}
                    label="Nahlásit uživatele"
                    isOpen={isReportOpen}
                    onOpenChange={setIsReportOpen}
                    returnFocusTo={friendshipIcon}
                  />
                ) : null}
              </>
            ) : null
          }
          friendRequest={
            profile && isRequestWaiting ? (
              <FriendRequestCard
                profile={profile}
                viewer={own.data}
                decision={decision}
              />
            ) : null
          }
          blockAction={
            // the superadmin's (#68): on top of every tab, the friendship is in the band (N46)
            profile && canBlock ? (
              <BlockUserDialog
                userId={userId}
                trigger={{ label: "Zablokovat uživatele" }}
                onBlocked={async () => {
                  toast.success("Uživatel je zablokovaný.")
                  await navigate({
                    to: ROUTES.adminDirectory,
                    search: { typ: "lide", stav: "zablokovani", id: userId },
                  })
                  void queryClient.invalidateQueries({
                    queryKey: publicUserKeys.person(userId),
                  })
                }}
                onFailed={(error) => toast.error(error.message)}
              />
            ) : null
          }
          inviteWall={
            isWallShown && pozvanka ? (
              <InviteProfileWall
                code={pozvanka}
                inviter={invite.data ?? undefined}
              />
            ) : undefined
          }
          report={
            // PO-17 (#542): signed in, not one's own profile; in the icon's menu when it has one (N46)
            canReport && !isReportInMenu ? (
              <ReportDialog
                targetType="user"
                targetId={userId}
                label="Nahlásit uživatele"
              />
            ) : null
          }
          renderRatingReport={(rating) =>
            // #67: an organizer's rating of this person, shown to everyone, stars alone too
            canReportRating({ authorId: rating.author?.id ?? null }, session.user) ? (
              <ReportDialog
                targetType="participant_rating"
                targetId={rating.id}
                label="Nahlásit"
                title="Nahlásit hodnocení"
                triggerName={`Nahlásit hodnocení od ${rating.author ? personLabel(rating.author) : "organizátora"}`}
                quote={rating.comment}
                stars={{ stars: rating.stars }}
                className="-ml-2"
              />
            ) : null
          }
          renderUpcomingEvent={(event) => (
            // Figma B-07f, B-07fd: the row card (Foto řádek) in its column, also on desktop — the
            // occupancy on it, not the viewer's place
            <CardSave event={event}>
              {(save) => (
                <EventCard
                  event={event}
                  variant="row"
                  isGroupShown
                  titleAs="h3"
                  save={save}
                />
              )}
            </CardSave>
          )}
        />
      </main>
    </>
  )
}
