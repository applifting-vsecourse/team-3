import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react"

import { BackLink, type BackLinkProps } from "@/components/BackLink/BackLink"
import { Breadcrumbs, type Crumb } from "@/components/Breadcrumbs/Breadcrumbs"
import { cn } from "@/lib/utils"

import { CornerMotif } from "./CornerMotif"
import { HeroMotif } from "./HeroMotif"
import { LogoMotif } from "./LogoMotif"
import { SectionCornerMotif } from "./SectionCornerMotif"
import { SectionMotif } from "./SectionMotif"

type PageBandProps = {
  title: ReactNode
  /** One supporting line (Figma Body/Intro). */
  description?: ReactNode
  /**
   * `section` – a top-level page (Akce, Skupiny, Moje akce): the logo motif rising from the
   * band's bottom edge, no logo by the title — the header has it right above (Verča 5. 12.). `sub` – a page under one of them (detail, form,
   * management, account): a back link instead of the mark. `hero` – the landing page: the
   * Hero-size title and its line, with the motif. `detail` – an event's detail (Figma A-05,
   * A-05d): as `sub` with the motif; on a phone the page puts its own bar and the photo above
   * the band, so the back link and the line show from `md` only.
   */
  variant?: "section" | "sub" | "hero" | "detail"
  /**
  /**
   * `section`: false leaves out the phone's corner motif; the desktop's motif stays — Správa
   * HobbyHubu (Figma S-02, S-02u, review #353).
   */
  hasCornerMotif?: boolean
  /** `sub`, `detail`: where the arrow leads. */
  back?: Omit<BackLinkProps, "isIconOnlyOnMobile">
  /**
   * `sub`, `detail`: the pages above this one (N27), in place of the back link. A detail shows
   * them on a phone too, over the activity; a compact band's phone bar keeps its arrow.
   */
  breadcrumbs?: Crumb[]
  /**
   * `sub`: on a phone only the arrow and the title in one bar (Figma Header/Sub) — forms
   * and management, where the content should start right away.
   */
  isCompactOnMobile?: boolean
  /**
   * `sub`: on a phone the title sits on the page without the band and the line (Figma B-01,
   * B-03 — sign-in and sign-up, where the form should start right away).
   */
  isPlainOnMobile?: boolean
  /** Above the title, e.g. the activity of an event (Figma A-05d). */
  eyebrow?: ReactNode
  /** Before the title, e.g. the avatar on /profil (#178). */
  leading?: ReactNode
  /** Right after the title, outside the H1: a small control about it (a group's type). */
  titleAside?: ReactNode
  /**
   * The page's one main action, beside the title on desktop (Založit akci, Založit skupinu); a
   * page whose phone layout has no room for a floating button keeps it in the band there too
   * (/akce, #420).
   */
  action?: ReactNode
  /** Tabs on the band's bottom edge (BandTabs), or what follows the title (the „Koná se“ stamp). */
  children?: ReactNode
  /**
   * `sub`: tabs on the band's bottom edge (BandTabs) — a profile's O mně / Přátelé / Hodnocení
   * (N46). The band then has the motif as a detail does (desktop from xl, a phone's corner) and
   * no room under the tabs.
   */
  tabs?: ReactNode
  /**
   * `hero`: beside the title, its line and the children on desktop, under them on a phone —
   * the landing page's panel „Teď chybí jeden“ (Figma A-01, A-01d).
   */
  aside?: ReactNode
}

/**
 * The dark green band every top-level page starts with (DESIGN.md › Layout, Figma „Úvodní
 * pás“): it continues the header, holds the page's H1 and one supporting line, and on
 * section pages the logo motif — the group missing one.
 */
export function PageBand({
  title,
  description,
  variant = "sub",
  hasCornerMotif = true,
  back,
  breadcrumbs,
  isCompactOnMobile = false,
  isPlainOnMobile = false,
  eyebrow,
  leading,
  titleAside,
  action,
  children,
  tabs,
  aside,
}: PageBandProps) {
  const isSection = variant === "section"
  const isHero = variant === "hero"
  const isDetail = variant === "detail"
  // a profile's tabs (N46)
  const hasSubTabs = tabs != null
  // the section motif stands left of the action, however wide it is (N41)
  const actionRef = useRef<HTMLDivElement>(null)
  const actionWidth = useWidth(actionRef, isSection && action != null)

  const heading = (
    <h1
      className={cn(
        "min-w-0 text-balance text-on-hero",
        isHero
          ? // stays left of the motif's ring (xl)
            "max-w-3xl type-hero"
          : isCompactOnMobile
            ? // the phone's bar title is Figma Header/Sub's Label/Strong
              "truncate text-sm font-semibold md:overflow-visible md:type-title md:whitespace-normal"
            : // the detail's title stays left of the motif's ring (xl)
              cn("type-title", isDetail && "xl:max-w-3xl"),
        isPlainOnMobile && "max-md:text-foreground",
        titleAside != null && "inline",
      )}
    >
      {title}
    </h1>
  )

  const content = (
    <>
      {breadcrumbs ? (
        <Breadcrumbs
          crumbs={breadcrumbs}
          className={cn("-my-2.5", (isCompactOnMobile || isPlainOnMobile) && "hidden md:block")}
        />
      ) : null}
      {/* with breadcrumbs, the arrow stays only in a compact band's phone bar */}
      {back && (!breadcrumbs || isCompactOnMobile || isPlainOnMobile) ? (
        <div className={cn(breadcrumbs ? "md:hidden" : isDetail && "hidden md:block")}>
          <BackLink
            {...back}
            isIconOnlyOnMobile={isCompactOnMobile}
          />
        </div>
      ) : null}
      {eyebrow ? <div className={cn(isCompactOnMobile && "hidden md:block")}>{eyebrow}</div> : null}
      <div
        className={cn(
          "flex items-center justify-between gap-6",
          // a profile (N46): on desktop the action follows the name, 32 px from it, as in Figma;
          // a phone keeps it at the edge
          hasSubTabs && "md:justify-start md:gap-8",
          // the arrow and the title share one bar on a phone
          isCompactOnMobile && "absolute top-2 right-4 left-14 h-10 md:static md:h-auto",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          {leading}
          {titleAside ? (
            // one line of text, so a wrapped title keeps the control right after its last word;
            // the no-break space keeps it from standing on a line alone
            <div className={cn("min-w-0 type-title text-balance", isDetail && "xl:max-w-3xl")}>
              {heading}
              {"\u00a0"}
              <span className="inline-flex align-middle">{titleAside}</span>
            </div>
          ) : (
            heading
          )}
        </div>
        {/* beside the title; on a phone most pages float their button above the bottom
              navigation instead and pass none here, /akce keeps it in the band (DESIGN.md ›
              Založit akci) */}
        {action ? (
          <div
            ref={actionRef}
            className="shrink-0"
          >
            {action}
          </div>
        ) : null}
      </div>
      {description ? (
        <p
          className={cn(
            "max-w-3xl text-on-hero-muted",
            isHero ? "type-lead" : "text-body md:type-intro",
            // a section band on a phone is just the title and its tabs (Figma A-02, A-07, C-01)
            (isSection || isDetail || isCompactOnMobile || isPlainOnMobile) && "hidden md:block",
          )}
        >
          {description}
        </p>
      ) : null}
      {isHero ? (
        // the ring hangs under the buttons, wherever the panel beside them puts them
        <div className="relative">
          {children}
          <HeroMotif />
        </div>
      ) : (
        children
      )}
      {tabs}
    </>
  )

  return (
    <div
      // tests find the band by it, not by where the title sits in the DOM (review #421)
      data-page-band=""
      // a phone's one bar (Figma Header/Sub, D-01, D-05, B-06, B-09): it takes the header's place
      // as SubBar does — the header steps aside (`Header`) and the bar stays at the top (#469)
      data-slot={isCompactOnMobile ? "sub-bar" : undefined}
      className={cn(
        "relative overflow-hidden border-b border-hero",
        isCompactOnMobile && "max-md:sticky max-md:top-0 max-md:z-40",
        // a plain band on a phone is the page itself: its back link and focus ring are the
        // page's, not the band's cream on cream (#370)
        isPlainOnMobile ? "md:on-hero" : "on-hero",
        // isolate: the landing page's motif sits behind the content (-z-10), not behind the band.
        // Only there: an isolated band would shut in the action that floats on a phone (Moje,
        // Skupiny), and the cards scrolling past would cover it (review #368)
        isHero && "isolate",
        isPlainOnMobile && "max-md:border-b-0",
      )}
    >
      {isDetail || hasSubTabs ? <LogoMotif /> : null}
      {isSection ? <SectionMotif actionWidth={actionWidth} /> : null}
      {/* a phone has the corner motif on the landing page too (Figma A-01 › Motiv loga (návrh 16)) */}
      {/* the landing page keeps it until its big motif shows (lg), the detail until md (review #263) */}
      {isDetail || isHero ? <CornerMotif isUntilLg={isHero} /> : null}
      {/* a section's band on a phone too (#298), above its tabs: the mark and the title are short */}
      {/* every section's action floats on a phone or stays on desktop (N19: /akce's too), so
          the corner's lime ring never sits behind a lime button (review #421) */}
      {(isSection && hasCornerMotif) || hasSubTabs ? <SectionCornerMotif /> : null}
      <div
        className={cn(
          "relative mx-auto flex w-full max-w-7xl flex-col px-4 md:px-10",
          isHero
            ? "gap-4 pt-8 pb-10 md:gap-6 md:pt-16 md:pb-16"
            : isSection
              ? "gap-3 pt-1 md:gap-2.5 md:pt-5"
              : cn(
                  "gap-3 md:gap-3 md:pb-9",
                  // phone: one bar (Header/Sub), the title on the page (B-03) or the plain band
                  isCompactOnMobile ? "py-2" : isPlainOnMobile ? "pt-8 pb-0" : "pt-4 pb-5",
                  // the tabs sit on the band's bottom edge (N46)
                  hasSubTabs && "pb-0 md:pb-0",
                  // without a back link the title starts lower (Figma B-01d, B-03d)
                  back ? "md:pt-5" : "md:pt-12",
                ),
          // without tabs on its edge the band keeps room under its line (N41)
          isSection && !children && "pb-5 md:pb-9",
        )}
      >
        {aside ? (
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:gap-16">
            <div className="flex min-w-0 flex-col gap-4 md:gap-6 lg:flex-1">{content}</div>
            <div className="lg:w-120 lg:shrink-0">{aside}</div>
          </div>
        ) : (
          content
        )}
      </div>
    </div>
  )
}

/** The element's width, followed as it changes; 0 until known or while `isOn` is false. */
function useWidth(ref: RefObject<HTMLElement | null>, isOn: boolean): number {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!isOn || !element) return
    setWidth(element.offsetWidth)
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(() => setWidth(element.offsetWidth))
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref, isOn])
  return isOn ? width : 0
}
