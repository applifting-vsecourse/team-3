import { Link } from "@tanstack/react-router"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"

import { useAcceptGroupInvite } from "@/features/groups/hooks/useGroupInvite"
import { groupInvitePath } from "@/features/groups/lib/groupInvite"
import { showGroupError } from "@/features/groups/lib/showGroupError"

import { MainButton } from "./MainButton"

/**
 * „Přidat se do skupiny“ with an admin's invite (#352): no request, no approval. A visitor goes
 * through signing in or up and back to the invite link, which then adds them (#37).
 */
export function InvitedJoin({ code, isSignedIn }: { code: string; isSignedIn: boolean }) {
  const accept = useAcceptGroupInvite(code)
  return (
    <div className="flex flex-col gap-2">
      {isSignedIn ? (
        <MainButton
          disabled={accept.isPending}
          onClick={() =>
            accept.mutate(undefined, {
              onSuccess: () => toast.success("Jsi členem skupiny."),
              onError: showGroupError,
            })
          }
        >
          {accept.isPending ? <Loader2 className="animate-spin" /> : null}
          Přidat se do skupiny
        </MainButton>
      ) : (
        <MainButton asChild>
          <Link
            to={ROUTES.login}
            search={{ from: groupInvitePath(code) }}
          >
            Přidat se do skupiny
          </Link>
        </MainButton>
      )}
      <p className="text-sm text-muted-foreground">
        Máš pozvánku od správce, přidáš se bez schvalování.
      </p>
    </div>
  )
}
