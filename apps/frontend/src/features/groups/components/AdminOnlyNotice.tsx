import { Link } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"

/**
 * Management and editing of a group are for its admins; the API answers 403 to anyone else as
 * well. It says why in a sentence, on the page, not in a card (#529). `title` is the page's
 * H1 where nothing else names the page (the management has no band for a non-admin); editing
 * and a new group event have their band's H1 already.
 */
export function AdminOnlyNotice({ groupId, title }: { groupId: string; title?: string }) {
  return (
    <div className="flex flex-col items-start gap-4">
      {title ? (
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{title}</h1>
      ) : null}
      <p className="text-body">Skupinu může spravovat jen její správce.</p>
      <Button
        asChild
        variant="outline"
      >
        <Link
          to="/skupiny/$groupId"
          params={{ groupId }}
        >
          Zpět na skupinu
        </Link>
      </Button>
    </div>
  )
}
