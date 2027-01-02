import { useRef, useState, type ReactNode, type RefObject } from "react"
import { Link } from "@tanstack/react-router"
import { Flag, Loader2, UserCheck, UserMinus, UserPlus, UserRoundClock, X } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"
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

import { RemoveFriendDialog } from "./RemoveFriendDialog"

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

/** The icon on the band: 44 px, the `on-hero` outline. */
const ICON_CLASS = "size-11 shrink-0 px-0"
const OUTLINE_ON_BAND =
  "border-on-hero bg-transparent text-on-hero hover:bg-hero-pattern hover:text-on-hero"

/**
 * The friendship as an icon beside the name in the profile's band (N46, #596 › Přátelé: „Přidat
 * do přátel stejně, třeba ikonka vedle jména“), by the viewer's relation (Figma B-07 · Stavy):
 * - a visitor: „Přidat do přátel“ leads to the sign-in and back;
 * - none: „Přidat do přátel“ sends the request at once — one tap, no menu of one item;
 * - my request waits: „Žádost odeslána“ over „Zrušit žádost“;
 * - theirs waits: no icon, the card under the band has the decision (`FriendRequestCard`);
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
  const cancel = useFriendshipChange("cancel", onChanged)
  const unfriend = useFriendshipChange("unfriend", onChanged)
  const isPending = [request, cancel, unfriend].some((change) => change.isPending)
  const [isRemoveOpen, setIsRemoveOpen] = useState(false)
  const ownTrigger = useRef<HTMLButtonElement>(null)
  const trigger = triggerRef ?? ownTrigger

  if (state === "self" || state === "incoming") return null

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

  const { title, triggerName, icon, entries } = ((): {
    title: string | null
    triggerName: string
    icon: ReactNode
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
      variant="outline"
      aria-label={only ? only.label : triggerName}
      title={only ? only.label : (title ?? undefined)}
      className={cn(ICON_CLASS, OUTLINE_ON_BAND)}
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
