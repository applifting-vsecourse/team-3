import { useEffect, useState } from "react"
import { Link, useLocation } from "@tanstack/react-router"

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
import { SESSION_EXPIRED_EVENT } from "@/lib/sessionExpired"

/**
 * The session ran out while the user was doing something (QA-A145): a 401 opens „Přihlášení
 * vypršelo“ with the way to sign in and come back right here, instead of an error with no next
 * step (DESIGN.md › Forms; Google Docs and Notion do the same). Signing out never opens it.
 */
export function SessionExpiredDialog() {
  const [isOpen, setIsOpen] = useState(false)
  const from = useLocation({ select: (location) => location.href })
  useEffect(() => {
    const open = () => setIsOpen(true)
    window.addEventListener(SESSION_EXPIRED_EVENT, open)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, open)
  }, [])
  return (
    <Dialog
      open={isOpen}
      onOpenChange={setIsOpen}
    >
      <DialogContent shape="question">
        <DialogHeader>
          <DialogTitle>Přihlášení vypršelo</DialogTitle>
          <DialogDescription>
            Přihlas se znovu a vrátíš se sem. Co máš rozepsané, si případně zkopíruj.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button
              type="button"
              variant="outline"
            >
              Zůstat tady
            </Button>
          </DialogClose>
          <Button asChild>
            <Link
              to={ROUTES.login}
              search={{ from }}
            >
              Přihlásit se
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
