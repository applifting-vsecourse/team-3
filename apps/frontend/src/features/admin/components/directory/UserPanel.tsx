import type { ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { UserRound } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { CardTag } from "@/components/CardTag/CardTag"
import { PersonAvatar } from "@/components/PersonAvatar/PersonAvatar"
import { StatusBadge } from "@/components/StatusBadge/StatusBadge"
import { Button } from "@/components/ui/button"

import {
  adminUserDetailQueryOptions,
  type AdminUserDetail,
} from "@/features/admin/api/directoryApi"
import {
  answeredLine,
  countLabel,
  dateLabel,
  eventDateLabel,
  eventStatus,
  groupStatus,
  userStatus,
  type DirectorySearch,
} from "@/features/admin/lib/directory"

import { InterventionHistory } from "./InterventionHistory"
import { PanelSection } from "./PanelSection"
import { PanelShell } from "./PanelShell"
import { PanelState } from "./PanelState"
import { ReportQuotes } from "./ReportQuotes"

type UserPanelProps = {
  viewerId: string
  userId: string
  search: DirectorySearch
  /** Zablokovat / Odblokovat: from the route, with its dialog. */
  actions: (user: AdminUserDetail) => ReactNode
}

/** What a run says on its right: its reports, else a state that isn't the usual one. */
function RunState({ run }: { run: AdminUserDetail["runs"][number] }) {
  if (run.openReports > 0) {
    return (
      <CardTag
        kind="reported"
        label={`${run.openReports} nahlášení`}
      />
    )
  }
  if (run.status === "published" || run.status === "active") return null
  return (
    <StatusBadge
      status={{
        kind: "moderation",
        ...(run.type === "event"
          ? eventStatus(run.status as "cancelled" | "hidden")
          : groupStatus(run.status as "inactive" | "hidden")),
      }}
    />
  )
}

/**
 * A user's panel in „Akce a lidé“ (#353, Figma S-02ud, S-02u): who it is, what they organize
 * and run with their reports, the reports of the profile, the history, and blocking set apart
 * at the bottom as the dangerous action it is.
 */
export function UserPanel({ viewerId, userId, search, actions }: UserPanelProps) {
  const query = useQuery(adminUserDetailQueryOptions(viewerId, userId))
  const user = query.data
  // a block resolves only the profile's and its deactivated events' reports (review #698):
  // the rest waits, blocked or not
  const answered = user ? answeredLine(user) : null
  return (
    <PanelShell
      search={search}
      backLabel="Lidé"
      kind={
        <>
          <UserRound
            aria-hidden
            className="size-4"
          />
          Uživatel
        </>
      }
    >
      {!user ? (
        <PanelState
          isLoading={query.isPending}
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <div className="flex items-center gap-3">
            <PersonAvatar
              name={user.name}
              className="size-14"
            />
            <div className="flex min-w-0 flex-col">
              <h2 className="type-card-title">{user.name}</h2>
              <p className="text-sm text-muted-foreground">
                {/* a long address may break anywhere, the date never („6. 12. 2|026“) */}
                <span className="break-all">{user.email}</span> ·{" "}
                <span className="whitespace-nowrap">účet od {dateLabel(user.createdAt)}</span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={{ kind: "moderation", ...userStatus(user) }} />
            {user.isAdmin ? (
              <StatusBadge
                status={{ kind: "moderation", label: "Správce HobbyHubu", tone: "quiet" }}
              />
            ) : null}
            {user.attention ? (
              <CardTag
                kind="reported"
                label={`${user.attention.reports} nahlášení`}
              />
            ) : null}
          </div>
          {user.blocked ? (
            <p className="text-sm">
              Zablokováno {dateLabel(user.blocked.at)}
              {user.blocked.by ? ` · ${user.blocked.by.name}` : null}
              {user.blockedReason ? ` · „${user.blockedReason}“` : null}
            </p>
          ) : (
            // a blocked user's profile is „nenalezeno“ for everyone
            <Button
              variant="outline"
              className="w-fit"
              asChild
            >
              <Link
                to={ROUTES.userProfile}
                params={{ userId: user.id }}
              >
                <UserRound />
                Veřejný profil
              </Link>
            </Button>
          )}
          {/* Figma S-02ud: under the profile, before what they run */}
          {answered ? <p className="text-sm text-muted-foreground">{answered}</p> : null}
          <PanelSection title="Co pořádá a spravuje">
            {user.runs.length === 0 ? (
              <p className="text-sm text-muted-foreground">Žádnou akci ani skupinu.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {user.runs.map((run) => (
                  <li
                    key={`${run.type}-${run.id}`}
                    className="flex items-center justify-between gap-3"
                  >
                    <div className="flex min-w-0 flex-col">
                      {run.type === "event" ? (
                        <Link
                          to={ROUTES.adminDirectory}
                          search={{ typ: "akce", id: run.id }}
                          className="text-sm underline underline-offset-4"
                        >
                          {run.title}
                        </Link>
                      ) : (
                        <Link
                          to={ROUTES.groupDetail}
                          params={{ groupId: run.id }}
                          className="text-sm underline underline-offset-4"
                        >
                          {run.title}
                        </Link>
                      )}
                      <span className="text-caption text-muted-foreground">
                        {run.type === "event"
                          ? // two events of the same name (a repeated one) tell apart by the date
                            run.startsAt
                            ? `akce · ${eventDateLabel(run.startsAt)}`
                            : "akce"
                          : `skupina · ${countLabel(run.members ?? 0, ["člen", "členové", "členů"])}`}
                      </span>
                    </div>
                    <RunState run={run} />
                  </li>
                ))}
              </ul>
            )}
          </PanelSection>
          <PanelSection title="Nahlášení profilu">
            {/* Figma S-02ud: „Žádné. Odeslaná nahlášení: 0.“ on one line */}
            {user.reports.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Žádné. Odeslaná nahlášení: {user.sentReports}.
              </p>
            ) : (
              <>
                <ReportQuotes reports={user.reports} />
                <p className="text-sm text-muted-foreground">
                  Odeslaná nahlášení: {user.sentReports}
                </p>
              </>
            )}
          </PanelSection>
          <PanelSection title="Historie zásahů">
            <InterventionHistory
              history={user.history}
              hasTarget
              empty="Zatím žádný zásah."
            />
          </PanelSection>
          {/* the superadmin can't block themselves or another superadmin (the API refuses) */}
          {user.isAdmin || user.id === viewerId ? null : (
            <PanelSection title="Nebezpečná akce">{actions(user)}</PanelSection>
          )}
        </>
      )}
    </PanelShell>
  )
}
