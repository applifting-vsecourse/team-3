import { useCallback, type ComponentProps } from "react"

import { chip, chipDefault } from "@/components/FilterChip/FilterChip"
import { TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useActiveTabInView } from "@/lib/useActiveTabInView"
import { edgeFadeClass, useEdgeFade } from "@/lib/useEdgeFade"
import { cn } from "@/lib/utils"

// chipSelected behind data-[state=active], class for class (Tailwind generates only classes it
// finds written out); ChipTabs.test.tsx checks the two match.
const chipActive =
  "data-[state=active]:border-foreground data-[state=active]:bg-foreground data-[state=active]:font-semibold data-[state=active]:text-background data-[state=active]:hover:bg-foreground/90 data-[state=active]:hover:text-background"

/**
 * Tabs inside a tab, drawn as filter chips (Figma Moje C-01, C-04: „Přihlášen · 4“ /
 * „Pořádám · 5“ under the band's Akce / Skupiny, #304). Built on the kit's Tabs, so the page
 * wraps the chips and their content in one `<Tabs>`; a phone scrolls them sideways, and the
 * edge with more behind it fades out (QA-18) – with Uložené (#546) the fourth chip on Moje is
 * off a 390 px screen and nothing else said it was there. The page opened at such a chip shows it.
 */
export function ChipTabs({ className, ...props }: ComponentProps<typeof TabsList>) {
  const [fadeRef, fade] = useEdgeFade<HTMLDivElement>()
  const inViewRef = useActiveTabInView<HTMLDivElement>()
  const stripRef = useCallback(
    (node: HTMLDivElement | null) => {
      const stopFade = fadeRef(node)
      const stopInView = inViewRef(node)
      return () => {
        stopFade?.()
        stopInView?.()
      }
    },
    [fadeRef, inViewRef],
  )
  return (
    <TabsList
      ref={stripRef}
      data-fade={fade}
      className={cn(
        // the kit's grey track is not there: the chips stand on the page, as the filter chips.
        // Sideways only: overflow-x makes the strip a scroller on both axes, and a wheel or a
        // finger moved it up and cut the chips' tops off. The 4 px above and below, taken back by
        // the margin, keep the focus ring in sight
        "-my-1 w-full max-w-full scroll-px-8 [scrollbar-width:none] justify-start gap-2 overflow-x-auto overflow-y-hidden rounded-none bg-transparent px-0 py-1 group-data-[orientation=horizontal]/tabs:h-auto [&::-webkit-scrollbar]:hidden",
        fade ? edgeFadeClass[fade] : undefined,
        className,
      )}
      {...props}
    />
  )
}

type ChipTabsItemProps = ComponentProps<typeof TabsTrigger> & {
  /** „Přihlášen · 4“; left out while it is not known. */
  count?: number
}

export function ChipTabsItem({ count, className, children, ...props }: ChipTabsItemProps) {
  return (
    <TabsTrigger
      className={cn(
        chip,
        chipDefault,
        chipActive,
        // the kit stretches its triggers to share the track and lifts the active one with a
        // shadow; DESIGN.md keeps shadows for what floats. Its underline of the line variant,
        // invisible but 5 px below the chip, made the strip taller than itself – it scrolled up
        "flex-none after:hidden group-data-[variant=default]/tabs-list:data-[state=active]:shadow-none",
        className,
      )}
      {...props}
    >
      {children}
      {count === undefined ? null : ` · ${count}`}
    </TabsTrigger>
  )
}
