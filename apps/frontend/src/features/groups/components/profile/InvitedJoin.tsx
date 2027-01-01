import type { ComponentProps, ComponentType } from "react"
import { Link } from "@tanstack/react-router"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import type { Button } from "@/components/ui/button"

import { useAcceptGroupInvite } from "@/features/groups/hooks/useGroupInvite"
import { groupInvitePath } from "@/features/groups/lib/groupInvite"
import { showGroupError } from "@/features/groups/lib/showGroupError"

/**
 * „Přidat se do skupiny“ with an admin's invite: no request, no approval. A visitor goes
 * through signing in or up and back to the invite link, which then adds them.
 */
export function InvitedJoin({
  code,
  isSignedIn,
  as: ActionButton,
}: {
  code: string
  isSignedIn: boolean
  /** The button of the place it stands in: the band's, or the bar's. */
  as: ComponentType<ComponentProps<typeof Button>>
}) {
  const accept = useAcceptGroupInvite(code)
  if (!isSignedIn) {
    return (
      <ActionButton asChild>
        <Link
          to={ROUTES.login}
          search={{ from: groupInvitePath(code) }}
        >
          Přidat se do skupiny
        </Link>
      </ActionButton>
    )
  }
  return (
    <ActionButton
      disabled={accept.isPending}
      // the promise, not `mutate`'s callbacks: a new member has no such button any more
      onClick={() =>
        void accept.mutateAsync().then(() => toast.success("Jsi členem skupiny."), showGroupError)
      }
    >
      {accept.isPending ? <Loader2 className="animate-spin" /> : null}
      Přidat se do skupiny
    </ActionButton>
  )
}
