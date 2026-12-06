import { Link } from "@tanstack/react-router"
import { FileText, Lock, LogOut, Settings2, ShieldCheck, UserRound } from "lucide-react"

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
          {/* who is signed in, as Google's and GitHub's menus say it: the name others see and
              the e-mail the account is; the full name and the rest are in Nastavení
              (Verča 5. 12.: three lines in three styles read oddly) */}
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-sm font-semibold">{user.nickname}</span>
            <span className="truncate text-sm font-normal text-muted-foreground">{user.email}</span>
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
        {/* the account apart from the profile (Verča 5. 12.), as GitHub's and Google's menus */}
        <DropdownMenuItem asChild>
          <Link to={ROUTES.settings}>
            <Settings2 className="size-4" />
            Nastavení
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
        {/* the rules and the privacy notice from every page (QA-A443) */}
        <DropdownMenuItem asChild>
          <Link to={ROUTES.privacy}>
            <Lock className="size-4" />
            Zpracování osobních údajů
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to={ROUTES.terms}>
            <FileText className="size-4" />
            Podmínky užívání
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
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
