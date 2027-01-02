import { Link } from "@tanstack/react-router"
import { Info, RefreshCw } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { HTTPError } from "@/lib/api-client"

type CatalogStateProps = {
  /** Queries the form waits for (the catalog, and the group when editing). */
  queries: readonly { error: Error | null; refetch: () => unknown }[]
  errorTitle?: string
}

/**
 * What a group page shows until its data (the catalog, the group) has loaded, or why it couldn't.
 * A 404 is the group that isn't there (the catalog is never missing): no retry that would get the
 * same answer, the way to the groups instead, as „Akce není dostupná“ (QA-A106, QA-A187).
 */
export function CatalogState({
  queries,
  errorTitle = "Formulář se nepodařilo načíst",
}: CatalogStateProps) {
  if (queries.some(({ error }) => error instanceof HTTPError && error.response.status === 404)) {
    return (
      <Alert variant="neutral">
        <Info aria-hidden />
        <AlertTitle>Skupina není dostupná</AlertTitle>
        <AlertDescription>
          <span>
            Odkaz je neplatný, nebo skupina už neexistuje.{" "}
            <Link
              to={ROUTES.groups}
              className="font-medium text-foreground underline underline-offset-4"
            >
              Prohlédnout skupiny
            </Link>
          </span>
        </AlertDescription>
      </Alert>
    )
  }
  if (queries.some((query) => query.error)) {
    return (
      <Alert variant="destructive">
        <AlertTitle>{errorTitle}</AlertTitle>
        <AlertDescription className="flex items-center justify-between gap-3">
          <span>Zkontroluj připojení a zkus to znovu.</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              for (const query of queries) if (query.error) void query.refetch()
            }}
          >
            <RefreshCw className="size-4" />
            Zkusit znovu
          </Button>
        </AlertDescription>
      </Alert>
    )
  }
  return (
    <div
      className="flex flex-col gap-6"
      aria-busy
      aria-label="Načítám"
    >
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="flex flex-col gap-2"
        >
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-11 w-full" />
        </div>
      ))}
    </div>
  )
}
