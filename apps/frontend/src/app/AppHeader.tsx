import type { ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"

import { Header } from "@/components/Header/Header"

import { isSuperadmin } from "@/features/admin/api/adminApi"
import { adminOpenReportsQueryOptions } from "@/features/admin/api/directoryApi"
import { HeaderMenu } from "@/features/auth/components/account/HeaderMenu"
import { useSession } from "@/features/auth/hooks/useSession"
import { NotificationBell } from "@/features/notifications/components/NotificationBell"

/**
 * The header with what depends on the session: the bell (#86), the user menu, „Moje“ and the
 * superadmin's „Správa“ (#353). Put
 * together here, in `app/`: a feature doesn't import from another one.
 */
export function AppHeader({ screenAction }: { screenAction?: ReactNode } = {}) {
  const { user } = useSession()
  const isAdmin = isSuperadmin(user)
  // the waiting reports by „Správa“ (#353); only the superadmin asks, the API refuses others
  const openReports = useQuery({
    ...adminOpenReportsQueryOptions(user?.id ?? ""),
    enabled: isAdmin,
  })
  return (
    <Header
      userMenu={<HeaderMenu />}
      isSignedIn={Boolean(user)}
      screenAction={screenAction}
      notifications={user ? <NotificationBell viewerId={user.id} /> : null}
      admin={isAdmin ? { openReports: openReports.data } : null}
    />
  )
}
