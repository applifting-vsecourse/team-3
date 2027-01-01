import { type ReactNode } from "react"
import { Link } from "@tanstack/react-router"
import { ArrowLeft, X } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import { type DirectorySearch } from "@/features/admin/lib/directory"

type PanelShellProps = {
  search: DirectorySearch
  /** „Akce“, „Uživatel“ with its icon. */
  kind: ReactNode
  /** The list the phone's back link returns to: „Akce“, „Lidé“. */
  backLabel: string
  children: ReactNode
}

/**
 * The panel beside the list on desktop and its own screen on a phone (Figma S-02d, S-02u): the
 * kind and × on desktop, the way back to the list on a phone.
 */
export function PanelShell({ search, kind, backLabel, children }: PanelShellProps) {
  const closed = { ...search, id: undefined }
  return (
    <div className="flex flex-col gap-4">
      <Link
        to={ROUTES.adminDirectory}
        search={closed}
        className="flex min-h-10 w-fit items-center gap-1.5 text-sm font-medium underline underline-offset-4 lg:hidden"
      >
        <ArrowLeft
          aria-hidden
          className="size-4"
        />
        {backLabel}
      </Link>
      <div className="hidden items-center justify-between gap-3 text-sm text-muted-foreground lg:flex">
        <span className="flex items-center gap-1.5">{kind}</span>
        <Button
          variant="ghost"
          size="icon"
          asChild
        >
          <Link
            to={ROUTES.adminDirectory}
            search={closed}
            aria-label="Zavřít panel"
          >
            <X />
          </Link>
        </Button>
      </div>
      {children}
    </div>
  )
}
