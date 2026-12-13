import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"

/** The e-mails the settings turned off, and where to turn them on. */
export function RequestEmailsOffNote() {
  return (
    <>
      E-maily o žádostech a přihláškách máš vypnuté v{" "}
      <Link
        to={ROUTES.settings}
        className="underline underline-offset-4"
      >
        Nastavení
      </Link>
      .
    </>
  )
}
