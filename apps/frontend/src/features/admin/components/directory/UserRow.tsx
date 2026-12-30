import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { PersonAvatar } from "@/components/PersonAvatar/PersonAvatar"
import { StatusBadge } from "@/components/StatusBadge/StatusBadge"
import { cn } from "@/lib/utils"

import type { DirectoryUser } from "@/features/admin/api/directoryApi"
import {
  dateLabel,
  userActivity,
  userAttention,
  userStatus,
  type DirectorySearch,
} from "@/features/admin/lib/directory"
import { DIRECTORY_ROW, USER_GRID } from "@/features/admin/lib/directoryColumns"

import { DirectoryAttention } from "./DirectoryAttention"
import { DirectoryCell } from "./DirectoryCell"
import { DirectoryRowChevron } from "./DirectoryRowChevron"

export function UserRow({ user, search }: { user: DirectoryUser; search: DirectorySearch }) {
  const isOpen = search.id === user.id
  return (
    <li>
      <Link
        to={ROUTES.adminDirectory}
        search={{ ...search, id: user.id }}
        aria-current={isOpen ? "true" : undefined}
        className={cn(DIRECTORY_ROW, USER_GRID, isOpen && "bg-accent")}
      >
        <DirectoryCell className="flex items-center gap-3">
          <PersonAvatar
            name={user.name}
            className="size-9"
          />
          <span className="flex min-w-0 flex-col">
            <span className="font-semibold text-foreground">{user.name}</span>
            <span className="truncate text-caption text-muted-foreground">{user.email}</span>
          </span>
        </DirectoryCell>
        <DirectoryCell className="text-muted-foreground lg:text-foreground">
          <span className="lg:hidden">Účet od </span>
          {dateLabel(user.createdAt)}
        </DirectoryCell>
        <DirectoryCell>{userActivity(user)}</DirectoryCell>
        <DirectoryCell className="flex flex-wrap items-center gap-2 lg:contents">
          <span className="order-2 lg:order-none">
            <DirectoryAttention
              text={userAttention(user)}
              isReport={Boolean(user.attention)}
            />
          </span>
          <span className="order-1 lg:order-none">
            <StatusBadge status={{ kind: "moderation", ...userStatus(user) }} />
          </span>
        </DirectoryCell>
        <DirectoryRowChevron />
      </Link>
    </li>
  )
}
