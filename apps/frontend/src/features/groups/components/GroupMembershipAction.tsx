import { useId, useState, type ComponentProps } from "react"
import { Link } from "@tanstack/react-router"
import { Info, Loader2, LogOut, Plus, X } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { RequestDialog } from "@/components/RequestDialog/RequestDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { personLabel } from "@/lib/person"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { InactiveGroupNotice } from "@/features/groups/components/InactiveGroupNotice"
import { useJoinGroup, useLeaveGroup } from "@/features/groups/hooks/useGroupMutations"

type GroupMembershipActionProps = {
  group: GroupDetail
  isSignedIn: boolean
  /** Login's `from`, so a visitor who signs in to join comes back to the group. */
  signInFrom: string
  /** The public group's join button; „Přidat se ke skupině“ away from its page (A-05i). */
  joinLabel?: string
}

const showError = (error: Error) => toast.error(error.message)

/**
 * The one main action of the group page, by the viewer's relation to the
 * group (Figma: A-08 · Stavy tlačítka skupiny, B-053). A deactivated group
 * only says so (#54); a block (#63) offers nothing.
 */
export function GroupMembershipAction({
  group,
  isSignedIn,
  signInFrom,
  joinLabel = "Přidat se",
}: GroupMembershipActionProps) {
  const join = useJoinGroup(group.id)
  const leave = useLeaveGroup(group.id)
  const membership = group.viewerMembership
  const leaveNoteId = useId()

  if (group.status !== "active") return <InactiveGroupNotice />
  if (!hasMembershipAction(group)) return null

  if (!isSignedIn) {
    return (
      <MainButton asChild>
        <Link
          to={ROUTES.login}
          search={{ from: signInFrom }}
        >
          Přidat se
        </Link>
      </MainButton>
    )
  }

  if (membership?.status === "active" && membership.role === "admin") {
    return (
      <div className="flex flex-col gap-2">
        <MainButton asChild>
          <Link
            to="/skupiny/$groupId/sprava"
            params={{ groupId: group.id }}
          >
            Spravovat skupinu
          </Link>
        </MainButton>
        {/* Figma D-01g: only admins create the group's events (#70) */}
        <Button
          asChild
          variant="outline"
          size="lg"
        >
          <Link
            to="/skupiny/$groupId/akce/nova"
            params={{ groupId: group.id }}
          >
            <Plus aria-hidden />
            Založit akci skupiny
          </Link>
        </Button>
      </div>
    )
  }

  if (membership?.status === "active") {
    return (
      <div className="flex flex-col gap-2">
        <Alert variant="neutral">
          <Info aria-hidden />
          <AlertTitle>Jsi členem skupiny</AlertTitle>
        </Alert>
        <Button
          variant="outline"
          size="lg"
          className="h-11 w-full"
          disabled={leave.isPending}
          aria-describedby={leaveNoteId}
          onClick={() => leave.mutate(undefined, { onError: showError })}
        >
          {leave.isPending ? <Loader2 className="animate-spin" /> : <LogOut />}
          Odejít ze skupiny
        </Button>
        {/* the places go with the membership (#266) */}
        <p
          id={leaveNoteId}
          className="text-sm text-muted-foreground"
        >
          Odchodem se odhlásíš i z nadcházejících akcí skupiny jen pro členy a zruší se tvoje
          čekající žádosti na ně.
        </p>
      </div>
    )
  }

  if (membership?.status === "pending") {
    return (
      <div className="flex flex-col gap-2">
        <Alert variant="info">
          <Info aria-hidden />
          <AlertTitle>Žádost čeká na schválení</AlertTitle>
          <AlertDescription>{approverSentence(group.admins)}</AlertDescription>
        </Alert>
        {/* a mistaken or reconsidered request is withdrawn before an admin decides */}
        <WithdrawRequestButton
          isPending={leave.isPending}
          onConfirm={() =>
            leave.mutate(undefined, {
              onSuccess: () => toast.success("Žádost je stažená"),
              onError: showError,
            })
          }
        />
      </div>
    )
  }

  if (group.type === "closed") {
    return (
      <div className="flex flex-col gap-2">
        {/* Figma A-08a / A-08ad: a request with an optional message for the admins (#175) */}
        <RequestDialog
          title="Požádat o členství?"
          description={`${group.name}. Správce žádost schválí nebo zamítne, do té doby ji můžeš stáhnout.`}
          label="Zpráva pro správce (nepovinné)"
          isPending={join.isPending}
          onSend={(message) =>
            join.mutateAsync(message).catch((error: Error) => {
              showError(error)
              throw error
            })
          }
        >
          <MainButton disabled={join.isPending}>Požádat o členství</MainButton>
        </RequestDialog>
        <p className="text-sm text-muted-foreground">Správce žádost schválí nebo zamítne.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <MainButton
        disabled={join.isPending}
        onClick={() => join.mutate(undefined, { onError: showError })}
      >
        {join.isPending ? <Loader2 className="animate-spin" /> : null}
        {joinLabel}
      </MainButton>
    </div>
  )
}

/**
 * Whether the action bar has anything to show, so it isn't drawn empty: a
 * deactivated group shows its notice; a block (#63) leaves nothing.
 */
export const hasMembershipAction = (group: GroupDetail): boolean =>
  group.status !== "active" || group.viewerMembership?.status !== "blocked"

/**
 * Figma: „Správce Tomáš Dvořák ji schválí nebo zamítne.“ — reworded without
 * „Správce“ before the name, which reads wrong for „Lucie Svobodová“; the
 * app doesn't know anyone's gender.
 */
function approverSentence(admins: GroupDetail["admins"]): string {
  const [only] = admins
  return admins.length === 1 && only
    ? `Schválí nebo zamítne ji ${personLabel(only)}.`
    : "Schválí nebo zamítne ji správa skupiny."
}

function MainButton(props: ComponentProps<typeof Button>) {
  return (
    <Button
      size="lg"
      className="h-11 w-full"
      {...props}
    />
  )
}

/**
 * „Stáhnout žádost“, worded like withdrawing a request to join an event
 * (Figma A-05b) and confirmed the same way, so a stray tap doesn't drop it.
 */
function WithdrawRequestButton({
  isPending,
  onConfirm,
}: {
  isPending: boolean
  onConfirm: () => void
}) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <Dialog
      open={isOpen}
      onOpenChange={setIsOpen}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="lg"
          className="h-11 w-full"
          // a second confirmation while the first is on its way would only fail
          disabled={isPending}
        >
          {isPending ? <Loader2 className="animate-spin" /> : <X />}
          Stáhnout žádost
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Stáhnout žádost o členství?</DialogTitle>
          <DialogDescription>
            Správce ji pak už neuvidí. O členství půjde kdykoli požádat znovu.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Zpět</Button>
          </DialogClose>
          <Button
            disabled={isPending}
            onClick={() => {
              onConfirm()
              setIsOpen(false)
            }}
          >
            Stáhnout žádost
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
