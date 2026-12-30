import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { StatusBadge } from "@/components/StatusBadge/StatusBadge"
import { cn } from "@/lib/utils"

import type { DirectoryGroup } from "@/features/admin/api/directoryApi"
import { countLabel, dateLabel, groupStatus, reportsLabel } from "@/features/admin/lib/directory"
import { DIRECTORY_ROW, GROUP_GRID } from "@/features/admin/lib/directoryColumns"

import { DirectoryAttention } from "./DirectoryAttention"
import { DirectoryCell } from "./DirectoryCell"
import { DirectoryRowChevron } from "./DirectoryRowChevron"

const MEMBERS = ["člen", "členové", "členů"] as const

/** A group opens its own page: there is no group panel in Správa (yet). */
export function GroupRow({ group }: { group: DirectoryGroup }) {
  const reports = group.openReports
  return (
    <li>
      <Link
        to={ROUTES.groupDetail}
        params={{ groupId: group.id }}
        className={cn(DIRECTORY_ROW, GROUP_GRID)}
      >
        <DirectoryCell className="flex flex-col">
          <span className="font-semibold text-foreground">{group.name}</span>
          <span className="text-caption text-muted-foreground">
            {group.activity} · {group.type === "public" ? "veřejná" : "neveřejná"}
          </span>
        </DirectoryCell>
        <DirectoryCell>
          <span className="lg:hidden">Spravuje </span>
          {group.admins.map((admin) => admin.name).join(", ") || "–"}
        </DirectoryCell>
        <DirectoryCell className="text-muted-foreground lg:text-foreground">
          {group.locality}
          <span className="lg:hidden"> · {countLabel(group.members, MEMBERS)}</span>
        </DirectoryCell>
        <DirectoryCell className="hidden lg:block">{group.members}</DirectoryCell>
        <DirectoryCell className="flex flex-wrap items-center gap-2 lg:contents">
          <span className="order-2 lg:order-none">
            <DirectoryAttention
              text={
                reports
                  ? reportsLabel(reports)
                  : group.deactivatedAt
                    ? `Neaktivní od ${dateLabel(group.deactivatedAt)}`
                    : null
              }
              isReport={Boolean(reports)}
            />
          </span>
          <span className="order-1 lg:order-none">
            <StatusBadge status={{ kind: "moderation", ...groupStatus(group.status) }} />
          </span>
        </DirectoryCell>
        <DirectoryRowChevron />
      </Link>
    </li>
  )
}
