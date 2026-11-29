import { Link } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"

/**
 * Management and editing of a group are for its admins; the API answers 403 to anyone else as
 * well. The page keeps its name as the H1 and says why in a sentence, on the page, not in a
 * card (#529, as „Správa akce“ for someone who doesn't organize the event).
 */
export function AdminOnlyNotice({ groupId }: { groupId: string }) {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Správa skupiny</h1>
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
