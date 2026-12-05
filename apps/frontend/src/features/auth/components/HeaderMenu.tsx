import { Link } from "@tanstack/react-router"
import { LogOut, ShieldCheck, UserRound } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { initials } from "@/lib/initials"

import { useAuthLinkFrom } from "@/features/auth/hooks/useAuthLinkFrom"
import { useSession } from "@/features/auth/hooks/useSession"
import { useSignOut } from "@/features/auth/hooks/useSignOut"

export function HeaderMenu() {
  const { user } = useSession()
  const signOut = useSignOut()
  // signing in or up from the header comes back to this page (#370)
  const from = useAuthLinkFrom()

  // On a phone, signing in lives in the bottom navigation („Přihlásit“) on every page, the
  // landing page too: once, as Airbnb's mobile web does (#469; Figma A-01 had it in the header
  // too). The header sits on the band (Figma Header/App desktop): cream ghost and outline buttons.
  if (!user) {
    return (
      <div className="hidden items-center gap-2 md:flex">
        <Button
          asChild
          variant="ghost"
          className="h-11 px-4 text-on-hero"
        >
          <Link
            to={ROUTES.login}
            search={{ from }}
          >
            Přihlásit se
          </Link>
        </Button>
        <Button
          asChild
          variant="outline"
          className="h-11 border-on-hero bg-transparent px-4 text-on-hero hover:bg-hero-pattern hover:text-on-hero"
        >
          <Link
            to={ROUTES.signup}
            search={{ from }}
          >
            Registrovat
          </Link>
        </Button>
      </div>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-lg"
          // the name says what the button shows (the initials) and whose menu it is: a label
          // without the visible text fails WCAG 2.5.3 Label in Name (#298)
          // #346: the nickname, as everyone else sees the user
          aria-label={`${initials(user.nickname)} – ${user.nickname}, uživatelské menu`}
          className="rounded-full"
        >
          <Avatar className="size-10 border border-on-hero-muted">
            <AvatarFallback className="bg-secondary text-sm font-semibold text-secondary-foreground">
              {initials(user.nickname)}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-56"
      >
        <DropdownMenuLabel>
          <div className="flex flex-col">
            <span className="text-sm leading-none font-medium">{user.nickname}</span>
            {/* the full name, which only the user and the people close to them see */}
            <span className="mt-1 text-xs text-muted-foreground">{user.name}</span>
            {/* accounts made since #37 have no username: B-010 doesn't ask for one */}
            {user.username ? (
              <span className="mt-1 text-xs text-muted-foreground">@{user.username}</span>
            ) : null}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {/* on a phone the profile is in the bottom navigation; on desktop only here (#178) */}
        <DropdownMenuItem asChild>
          <Link to={ROUTES.profile}>
            <UserRound className="size-4" />
            Můj profil
          </Link>
        </DropdownMenuItem>
        {/* PO 26. 11.: the superadmin's own section; the session's role, the API decides again */}
        {user.role === "admin" ? (
          <DropdownMenuItem asChild>
            <Link to={ROUTES.admin}>
              <ShieldCheck className="size-4" />
              Správa HobbyHubu
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          onSelect={() => signOut.mutate()}
          disabled={signOut.isPending}
        >
          <LogOut className="size-4" />
          Odhlásit se
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
