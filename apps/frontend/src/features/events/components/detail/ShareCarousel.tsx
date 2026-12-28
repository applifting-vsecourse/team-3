import { useCallback, useId, useRef, type KeyboardEvent } from "react"

import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"

import type { ShareImage } from "@/features/events/hooks/useShareImages"

type ShareCarouselProps = {
  images: ShareImage[] | undefined
  current: number
  onCurrentChange: (index: number) => void
}

/**
 * The images side by side, one in view, snapping as they are swiped (Strava's carousel), and
 * the dots under them. The strip is a stop of its own: ←/→ (Home/End) move it; the dots are a
 * single-choice group of the kit, so the arrows move between them too and a screen reader
 * hears which image is in view. Each slide is named „Nálepka, 1 ze 3“.
 */
export function ShareCarousel({ images, current, onCurrentChange }: ShareCarouselProps) {
  const stripRef = useRef<HTMLDivElement>(null)
  const id = useId()

  const scrollTo = useCallback(
    (index: number) => {
      onCurrentChange(index)
      const strip = stripRef.current
      if (!strip || typeof strip.scrollTo !== "function") return
      const isReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      strip.scrollTo({ left: index * strip.clientWidth, behavior: isReduced ? "auto" : "smooth" })
    },
    [onCurrentChange],
  )

  if (!images) {
    return (
      <div
        role="status"
        className="flex flex-col items-center gap-3"
      >
        <span className="sr-only">Připravujeme obrázky…</span>
        <Skeleton className="h-72 w-56 rounded-xl" />
        <Skeleton className="h-2 w-12 rounded-full" />
      </div>
    )
  }
  if (images.length === 0) return null

  const count = images.length
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = {
      ArrowLeft: current - 1,
      ArrowRight: current + 1,
      Home: 0,
      End: count - 1,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    scrollTo(Math.max(0, Math.min(count - 1, next)))
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-labelledby={`${id}-label`}
      className="flex min-w-0 flex-col items-center gap-3"
    >
      <h3
        id={`${id}-label`}
        className="sr-only"
      >
        Obrázky ke sdílení
      </h3>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- ←/→ move the strip (APG carousel) */}
      <div
        ref={stripRef}
        role="group"
        // a scrolling region is reachable by the keyboard (WCAG 2.1.1), and ←/→ move it
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        aria-label="Obrázky ke sdílení, šipkami vlevo a vpravo"
        onKeyDown={onKeyDown}
        onScroll={(event) => {
          const strip = event.currentTarget
          if (strip.clientWidth === 0) return
          const index = Math.round(strip.scrollLeft / strip.clientWidth)
          if (index !== current && index >= 0 && index < count) onCurrentChange(index)
        }}
        // vaul would take a sideways swipe for dragging the sheet
        data-vaul-no-drag
        className="flex w-full snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto overflow-y-hidden rounded-xl focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-scrollbar]:hidden"
      >
        {images.map((image, index) => (
          <div
            key={image.kind}
            role="group"
            aria-roledescription="snímek"
            aria-label={`${image.label}, ${index + 1} ze ${count}`}
            aria-hidden={index !== current || undefined}
            className="flex w-full shrink-0 snap-center flex-col items-center gap-2 py-1"
          >
            <div className="relative">
              <img
                src={image.url}
                width={image.width}
                height={image.height}
                alt={image.alt}
                className={cn(
                  "h-72 w-auto rounded-xl border border-card-border",
                  image.kind === "sticker" && "checkerboard",
                )}
              />
              {image.kind === "sticker" ? (
                <span className="absolute top-2 left-2 inline-flex min-h-6 items-center rounded-full border border-control-border bg-card px-2 text-xs font-semibold text-foreground">
                  Průhledné
                </span>
              ) : null}
            </div>
            <span className="text-caption text-muted-foreground">{image.label}</span>
          </div>
        ))}
      </div>
      {count > 1 ? (
        <ToggleGroup
          type="single"
          value={images[current]?.kind}
          // a click on the dot in view keeps it: there is always an image to send
          onValueChange={(value) => {
            const index = images.findIndex((image) => image.kind === value)
            if (index >= 0) scrollTo(index)
          }}
          aria-label="Vybrat obrázek"
          className="gap-0"
        >
          {images.map((image) => (
            <ToggleGroupItem
              key={image.kind}
              value={image.kind}
              aria-label={image.label}
              // the dot is small, its target 40 × 40 (DESIGN.md › Accessibility)
              className="group size-10 min-w-10 rounded-full p-0 hover:bg-transparent data-[state=on]:bg-transparent"
            >
              <span
                aria-hidden
                className="size-2 rounded-full border border-control-border bg-transparent group-data-[state=on]:border-foreground group-data-[state=on]:bg-foreground"
              />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}
    </section>
  )
}
