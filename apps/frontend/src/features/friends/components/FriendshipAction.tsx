import { useRef, useState, type ReactNode, type RefObject } from "react"
import { Link } from "@tanstack/react-router"
import {
  Check,
  Flag,
  Loader2,
  UserCheck,
  UserMinus,
  UserPlus,
  UserRoundClock,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

import type { FriendshipState } from "@/features/friends/api/friendsSchemas"
import { useFriendshipChange } from "@/features/friends/hooks/useFriendMutations"

type FriendshipActionProps = {
  userId: string
  /** The person's name, for the toasts and the dialog. */
  name: string
  /** How the viewer stands to them; null for a visitor. */
  state: FriendshipState | null
  /** Login's `from`, so a visitor who signs in to add a friend comes back to the profile. */
  signInFrom: string
  /** Refreshes the profile (its state and Kam jde): the route's, it belongs to another feature. */
  onChanged?: () => Promise<unknown>
  /** „Nahlásit uživatele“ in the icon's menu (N46); the route opens the report's dialog. */
  onReport?: () => void
  /**
   * The icon itself, so a dialog opened from its menu by someone else (the report) can give
   * the focus back to it on close; the menu item is gone by then (review #429).
   */
  triggerRef?: RefObject<HTMLButtonElement | null>
}

type MenuEntry = {
  label: string
  icon: ReactNode
  onSelect: () => void
  isDestructive?: boolean
}

const showError = (error: Error) => toast.error(error.message)

/** The icon on the band (N46): 44 px, the `on-hero` outline; lime when something waits for me. */
const ICON_CLASS = "size-11 shrink-0 px-0"
const OUTLINE_ON_BAND =
  "border-on-hero bg-transparent text-on-hero hover:bg-hero-pattern hover:text-on-hero"

/**
 * The friendship as an icon beside the name in the profile's band (N46, #596 › Přátelé: „Přidat
 * do přátel stejně, třeba ikonka vedle jména“), by the viewer's relation (Figma B-07 · Stavy):
 * - a visitor: „Přidat do přátel“ leads to the sign-in and back;
 * - none: „Přidat do přátel“ sends the request at once — one tap, no menu of one item;
 * - my request waits: „Žádost odeslána“ over „Zrušit žádost“;
 * - theirs waits: a lime icon, „Posílá ti žádost o přátelství“ over „Přijmout žádost“ and
 *   „Odmítnout“ (one request per pair: no „Přidat do přátel“ then);
 * - friends: „Jste přátelé“ over „Odebrat z přátel“, which asks first (B-07h).
 * `onReport` adds „Nahlásit uživatele“ to the menu. Whenever only one entry is left, the icon
 * does it straight away (its name says what) instead of opening a menu of one item.
 */
export function FriendshipAction({
  userId,
  name,
  state,
  signInFrom,
  onChanged,
  onReport,
  triggerRef,
}: FriendshipActionProps) {
  const request = useFriendshipChange("request", onChanged)
  const accept = useFriendshipChange("accept", onChanged)
  const reject = useFriendshipChange("reject", onChanged)
  const cancel = useFriendshipChange("cancel", onChanged)
  const unfriend = useFriendshipChange("unfriend", onChanged)
  const isPending = [request, accept, reject, cancel, unfriend].some((change) => change.isPending)
  const [isRemoveOpen, setIsRemoveOpen] = useState(false)
  const ownTrigger = useRef<HTMLButtonElement>(null)
  const trigger = triggerRef ?? ownTrigger

  if (state === "self") return null

  if (state === null) {
    return (
      <Button
        asChild
        variant="outline"
        className={cn(ICON_CLASS, OUTLINE_ON_BAND)}
      >
        <Link
          to={ROUTES.login}
          search={{ from: signInFrom }}
          aria-label="Přidat do přátel"
          title="Přidat do přátel"
        >
          <UserPlus aria-hidden />
        </Link>
      </Button>
    )
  }

  const sendRequest = () =>
    request.mutate(userId, {
      onSuccess: (next) =>
        toast.success(
          next === "friends"
            ? `${name} je teď mezi přáteli.`
            : // the notice that said it is gone with the block (N46): the toast says it now
              "Žádost odeslána. Až ji přijme, uvidíš, kam chodí.",
        ),
      onError: showError,
    })
  const report: MenuEntry[] = onReport
    ? [{ label: "Nahlásit uživatele", icon: <Flag aria-hidden />, onSelect: onReport }]
    : []

  const { title, triggerName, icon, isLime, entries } = ((): {
    title: string | null
    triggerName: string
    icon: ReactNode
    isLime?: boolean
    entries: MenuEntry[]
  } => {
    switch (state) {
      case "none":
        return {
          title: null,
          triggerName: "Přidat do přátel",
          icon: <UserPlus aria-hidden />,
          // adding is the profile's one main thing: straight away, reporting stays at the bottom
          entries: [
            { label: "Přidat do přátel", icon: <UserPlus aria-hidden />, onSelect: sendRequest },
          ],
        }
      case "outgoing":
        return {
          title: "Žádost odeslána",
          triggerName: "Žádost odeslána – možnosti",
          icon: <UserRoundClock aria-hidden />,
          entries: [
            {
              label: "Zrušit žádost",
              icon: <X aria-hidden />,
              onSelect: () =>
                cancel.mutate(userId, {
                  onSuccess: () => toast.success("Žádost je zrušená."),
                  onError: showError,
                }),
            },
            ...report,
          ],
        }
      case "incoming":
        return {
          title: "Posílá ti žádost o přátelství",
          triggerName: "Žádost o přátelství – možnosti",
          icon: <UserPlus aria-hidden />,
          isLime: true,
          entries: [
            {
              label: "Přijmout žádost",
              icon: <Check aria-hidden />,
              // accept only accepts (QA-A108): a stale page never sends a new request
              onSelect: () =>
                accept.mutate(userId, {
                  onSuccess: () => toast.success(`${name} je teď mezi přáteli.`),
                  onError: showError,
                }),
            },
            {
              label: "Odmítnout",
              icon: <X aria-hidden />,
              onSelect: () =>
                reject.mutate(userId, {
                  onSuccess: () => toast.success("Žádost odmítnuta."),
                  onError: showError,
                }),
            },
            ...report,
          ],
        }
      case "friends":
        return {
          title: "Jste přátelé",
          triggerName: "Přátelé – možnosti",
          icon: <UserCheck aria-hidden />,
          entries: [
            {
              label: "Odebrat z přátel",
              icon: <UserMinus aria-hidden />,
              onSelect: () => setIsRemoveOpen(true),
              isDestructive: true,
            },
            ...report,
          ],
        }
    }
  })()

  const only = entries.length === 1 ? entries[0] : null
  const button = (
    <Button
      ref={trigger}
      variant={isLime ? "default" : "outline"}
      aria-label={only ? only.label : triggerName}
      title={only ? only.label : (title ?? undefined)}
      // the band's primary is lime (`on-hero`)
      className={cn(ICON_CLASS, !isLime && OUTLINE_ON_BAND)}
      disabled={isPending}
      onClick={only ? only.onSelect : undefined}
    >
      {isPending ? <Loader2 className="animate-spin" /> : icon}
    </Button>
  )

  return (
    <>
      {only ? (
        button
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {title ? <DropdownMenuLabel>{title}</DropdownMenuLabel> : null}
            {entries.map((entry) => (
              <DropdownMenuItem
                key={entry.label}
                variant={entry.isDestructive ? "destructive" : "default"}
                onSelect={entry.onSelect}
              >
                {entry.icon}
                {entry.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {state === "friends" ? (
        <RemoveFriendDialog
          name={name}
          isOpen={isRemoveOpen}
          onOpenChange={setIsRemoveOpen}
          isPending={unfriend.isPending}
          returnFocusTo={trigger}
          onConfirm={() =>
            unfriend.mutate(userId, {
              onSuccess: () => toast.success("Odebráno z přátel."),
              onError: showError,
            })
          }
        />
      ) : null}
    </>
  )
}

/** „Odebrat z přátel?“ (Figma B-07h), so a stray tap doesn't drop a friend. */
function RemoveFriendDialog({
  name,
  isOpen,
  onOpenChange,
  isPending,
  returnFocusTo,
  onConfirm,
}: {
  name: string
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  isPending: boolean
  returnFocusTo: RefObject<HTMLButtonElement | null>
  onConfirm: () => void
}) {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={onOpenChange}
    >
      <DialogContent
        shape="question"
        // the dialog opens from the menu, whose item is gone by then: back to the icon on
        // close, not to <body>, so a keyboard or screen reader user keeps their place (#429)
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocusTo.current?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>Odebrat z přátel?</DialogTitle>
          <DialogDescription>
            Přestanete vidět, kam chodíte. {name} se o tom nedozví a přidat se můžete znovu.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Zpět</Button>
          </DialogClose>
          <Button
            variant="destructive"
            disabled={isPending}
            onClick={() => {
              onConfirm()
              onOpenChange(false)
            }}
          >
            Odebrat
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
