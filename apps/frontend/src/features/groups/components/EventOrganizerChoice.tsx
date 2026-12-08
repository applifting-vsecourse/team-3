import type { MouseEvent } from "react"
import { Link } from "@tanstack/react-router"
import { User, Users } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { chip, chipDefault, chipSelected } from "@/components/FilterChip/FilterChip"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import { useMyGroups } from "@/features/groups/hooks/useMyGroups"

type EventOrganizerChoiceProps = {
  viewerId: string
  /** The group the form creates the event for; null for one's own event. */
  groupId: string | null
  /**
   * Before the other form opens (QA-11): the page carries what is typed over. Only for a plain
   * click — a new tab or window opens its own empty form.
   */
  onSwitch?: (groupId: string | null) => void
}

const isPlainClick = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey

/**
 * „Pořádá“ above the event form (PO 26. 11.: „Při vytváření akce nemůžu založit akci pod
 * skupinou a nemohu si v tom případě vybrat, jestli je private nebo public“): an admin of a
 * group picks who organizes — themselves or the group, whose form asks who may see it
 * (public / members, #70). Only for who runs at least one active group; nobody else has a
 * choice. Links, so each form keeps its own address and the back button.
 */
/**
 * A single choice drawn as Filter chips, dark once picked (DESIGN.md › Okolí: a single-choice
 * group of chips), not the page's primary button twice over (review #439). 40 px for the finger.
 */
const chipClass = (isPicked: boolean) => cn(chip, "h-10", isPicked ? chipSelected : chipDefault)

export function EventOrganizerChoice({ viewerId, groupId, onSwitch }: EventOrganizerChoiceProps) {
  const { sections } = useMyGroups(viewerId)
  const switchTo = (next: string | null) => (event: MouseEvent) => {
    if (next !== groupId && isPlainClick(event)) onSwitch?.(next)
  }
  const running = sections?.running ?? []
  if (running.length === 0) return null
  return (
    <nav
      aria-label="Kdo akci pořádá"
      className="flex flex-col gap-2"
    >
      <p className="text-sm leading-none font-medium">Pořádá</p>
      <ul className="flex flex-wrap gap-2">
        <li>
          <Button
            asChild
            variant="outline"
            className={chipClass(groupId === null)}
          >
            <Link
              to={ROUTES.newEvent}
              // the draft goes along (QA-11): nothing is lost, nothing to ask (QA-A038)
              ignoreBlocker
              onClick={switchTo(null)}
              aria-current={groupId === null ? "page" : undefined}
            >
              <User aria-hidden />
              Já
            </Link>
          </Button>
        </li>
        {running.map((group) => (
          <li key={group.id}>
            <Button
              asChild
              variant="outline"
              className={chipClass(groupId === group.id)}
            >
              <Link
                to="/skupiny/$groupId/akce/nova"
                params={{ groupId: group.id }}
                ignoreBlocker
                onClick={switchTo(group.id)}
                aria-current={groupId === group.id ? "page" : undefined}
              >
                <Users aria-hidden />
                {group.name}
              </Link>
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        Akce skupiny může být veřejná, nebo jen pro členy. Po přepnutí vyplněné údaje zůstanou, jen
        aktivita a „Kdo akci uvidí“ se můžou změnit podle pořadatele.
      </p>
    </nav>
  )
}
