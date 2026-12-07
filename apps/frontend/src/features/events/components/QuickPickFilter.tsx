import { useId, useRef, useState } from "react"
import {
  Calendar,
  Heart,
  List,
  MapPin,
  ThumbsUp,
  UserPlus,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react"

import { FilterChip } from "@/components/FilterChip/FilterChip"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import { cn } from "@/lib/utils"

import { PICK_LABELS, type QuickPick } from "@/features/events/lib/eventsSearch"

/** „Všechny akce“ in the menu's radio group, which needs a string for it. */
const ALL_EVENTS = "vsechny"

const ICONS: Record<QuickPick | typeof ALL_EVENTS, LucideIcon> = {
  [ALL_EVENTS]: List,
  "tady-chybis": UserPlus,
  "tento-vikend": Calendar,
  "podle-zajmu": Heart,
  "kousek-od-tebe": MapPin,
  "od-hodnocenych": ThumbsUp,
}

export type QuickPickOption = {
  /** Undefined: „Všechny akce“. */
  pick: QuickPick | undefined
  label: string
  /** What the pick shows, as the landing page's section says it (Figma A-02r). */
  description: string
  /** Left out while it loads, or when no pick has an event (#469). */
  count?: number | string
}

type QuickPickFilterProps = {
  options: QuickPickOption[]
  /** The active pick; undefined for „Všechny akce“, null when a hand-changed filter left none. */
  value: QuickPick | undefined | null
  onSelect: (pick: QuickPick | undefined) => void
}

const withCount = (label: string, count: number | string | undefined) =>
  count === undefined ? label : `${label} · ${count}`

/**
 * „Rychlé filtry“, the first chip of /akce's filters (#349, Figma A-02r, A-02rd, N47 C): the quick
 * picks used to be tabs on the band, which nobody noticed (PO 16. 11.). Always dark, with a bolt;
 * with a pick on it names the pick and its count. A pick applies at once, as the tab did — no
 * „Zobrazit…“ as in the other filters' panels, the count is in the option already.
 * Desktop: the kit's menu under the chip (a radio group: arrow keys, the picked one checked).
 * Phone: a bottom panel, as the other chips open.
 */
export function QuickPickFilter({ options, value, onSelect }: QuickPickFilterProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const [isOpen, setIsOpen] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)
  // an option is named by its label and count, its line describes it: a screen reader hears
  // „Tady chybíš · 3“ first, not the whole sentence as the name
  const baseId = useId()
  const aria = (option: QuickPickOption) => {
    const id = `${baseId}-${option.pick ?? ALL_EVENTS}`
    return { "aria-labelledby": id, "aria-describedby": `${id}-popis`, id }
  }
  const active = value === null ? undefined : options.find((option) => option.pick === value)
  // „Všechny akce“ is no pick to name: the chip then says what it is
  const shown = active?.pick ? withCount(active.label, active.count) : undefined
  const fallbackName = value ? PICK_LABELS[value] : undefined
  const chipText = shown ?? fallbackName

  const select = (pick: QuickPick | undefined) => {
    setIsOpen(false)
    onSelect(pick)
  }

  const trigger = (
    <FilterChip
      isSelected
      // the bolt makes children more than the text, so the name is spelled out
      aria-label={chipText ? `Rychlé filtry: ${chipText}` : "Rychlé filtry"}
    >
      <Zap aria-hidden />
      {chipText ?? "Rychlé filtry"}
    </FilterChip>
  )

  if (isDesktop) {
    return (
      <DropdownMenu
        open={isOpen}
        onOpenChange={setIsOpen}
      >
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          collisionPadding={16}
          aria-label="Rychlé filtry"
          // Figma A-02rd: 300 px; DESIGN.md › Menus
          className="w-75 rounded-2xl border-card-border p-1.5"
        >
          <DropdownMenuRadioGroup
            value={value === null ? "" : (value ?? ALL_EVENTS)}
            onValueChange={(next) => select(next === ALL_EVENTS ? undefined : (next as QuickPick))}
          >
            {options.map((option) => (
              <DropdownMenuRadioItem
                key={option.pick ?? ALL_EVENTS}
                value={option.pick ?? ALL_EVENTS}
                aria-labelledby={aria(option)["aria-labelledby"]}
                aria-describedby={aria(option)["aria-describedby"]}
                // the icon takes the check's place: the picked one is dark instead (Figma A-02rd);
                // the kit's indicator is its first child
                className={cn(
                  "items-start gap-2.5 rounded-lg py-2 pl-2.5 *:first:hidden",
                  // a focused option is light, the picked one dark — the kit's focus is dark too
                  "focus:bg-accent focus:text-foreground",
                  "data-[state=checked]:bg-hero data-[state=checked]:text-on-hero data-[state=checked]:focus:bg-hero data-[state=checked]:focus:text-on-hero",
                  "data-[state=checked]:focus-visible:ring-2 data-[state=checked]:focus-visible:ring-ring data-[state=checked]:focus-visible:ring-offset-2",
                )}
              >
                <OptionContent
                  option={option}
                  id={aria(option).id}
                />
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }

  return (
    <Drawer
      open={isOpen}
      onOpenChange={setIsOpen}
    >
      <DrawerTrigger asChild>{trigger}</DrawerTrigger>
      <DrawerContent
        aria-describedby={undefined}
        // vaul leaves the focus on the chip behind the panel: the title starts it, as in FilterPanel
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          titleRef.current?.focus({ preventScroll: true })
        }}
      >
        <DrawerHeader className="flex-row items-center gap-2 px-4 py-2">
          {/* focusable only from code, as the start of the panel; not a control, so no ring */}
          <DrawerTitle
            ref={titleRef}
            tabIndex={-1}
            className="flex-1 text-left text-lg tracking-tight outline-none"
          >
            Rychlé filtry
          </DrawerTitle>
          <DrawerClose asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Zavřít"
            >
              <X className="size-6" />
            </Button>
          </DrawerClose>
        </DrawerHeader>
        <ul className="flex min-h-0 flex-col gap-1 overflow-y-auto px-4 pb-6">
          {options.map((option) => {
            const isActive = value !== null && option.pick === value
            return (
              <li key={option.pick ?? ALL_EVENTS}>
                <button
                  type="button"
                  aria-current={isActive ? "true" : undefined}
                  aria-labelledby={aria(option)["aria-labelledby"]}
                  aria-describedby={aria(option)["aria-describedby"]}
                  onClick={() => select(option.pick)}
                  className={cn(
                    "flex min-h-11 w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                    isActive ? "bg-hero text-on-hero" : "hover:bg-accent",
                  )}
                >
                  <OptionContent
                    option={option}
                    id={aria(option).id}
                    isActive={isActive}
                  />
                </button>
              </li>
            )
          })}
        </ul>
      </DrawerContent>
    </Drawer>
  )
}

function OptionContent({
  option,
  id,
  isActive,
}: {
  option: QuickPickOption
  /** The label's id; the line's is `${id}-popis`. */
  id: string
  isActive?: boolean
}) {
  const Icon = ICONS[option.pick ?? ALL_EVENTS]
  return (
    <>
      <Icon
        aria-hidden
        // its own text colour: the kit's menu item turns an icon without one cream on focus,
        // invisible on the light focused option
        className="mt-0.5 size-4 shrink-0 text-current"
      />
      <span className="flex flex-col gap-0.5">
        <span
          id={id}
          className="font-semibold"
        >
          {withCount(option.label, option.count)}
        </span>
        <span
          id={`${id}-popis`}
          className={cn(
            "text-xs",
            // the menu's checked item carries data-state, the panel's button passes isActive
            isActive
              ? "text-on-hero-muted"
              : "text-muted-foreground in-data-[state=checked]:text-on-hero-muted",
          )}
        >
          {option.description}
        </span>
      </span>
    </>
  )
}
