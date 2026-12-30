import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

export function EventNotFound() {
  return (
    <section className="flex flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Akce není dostupná</h1>
      {/* the same for an unknown and a deactivated event (#308): nobody learns which */}
      <p className="text-muted-foreground">Odkaz je neplatný, nebo akce už není k dispozici.</p>
      <Button
        asChild
        className="mt-3"
      >
        <Link to={ROUTES.events}>Prohlédnout akce</Link>
      </Button>
    </section>
  )
}
