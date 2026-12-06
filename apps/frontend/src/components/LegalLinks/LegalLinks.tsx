import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { cn } from "@/lib/utils"

/**
 * Podmínky and Zpracování osobních údajů, a click away wherever someone may want them (QA-A443,
 * GDPR art. 12(1), EDPB WP260: „easily accessible“ at any time): the landing page, Nastavení,
 * the account menu. Not only at the sign-up.
 */
export function LegalLinks({ className }: { className?: string }) {
  return (
    <nav
      aria-label="Právní informace"
      className={cn("flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground", className)}
    >
      <Link
        to={ROUTES.terms}
        className="underline underline-offset-4 hover:text-foreground"
      >
        Podmínky užívání
      </Link>
      <Link
        to={ROUTES.privacy}
        className="underline underline-offset-4 hover:text-foreground"
      >
        Zpracování osobních údajů
      </Link>
    </nav>
  )
}
