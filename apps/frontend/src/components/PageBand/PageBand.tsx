import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react"

import { BackLink, type BackLinkProps } from "@/components/BackLink/BackLink"
import { Breadcrumbs, type Crumb } from "@/components/Breadcrumbs/Breadcrumbs"
import { cn } from "@/lib/utils"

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
  /**
   * `section`: the tabs run under the motif on desktop (/akce, six quick picks), so it rises
   * from the tabs' top line instead of the band's bottom edge (#298).
   */
  isMotifAboveTabs?: boolean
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
  isMotifAboveTabs = false,
  back,
  breadcrumbs,
  isCompactOnMobile = false,
  isPlainOnMobile = false,
  eyebrow,
  leading,
  action,
  children,
  tabs,
  aside,
}: PageBandProps) {
  const isSection = variant === "section"
  const isHero = variant === "hero"
  const isDetail = variant === "detail"
  // a section's children are the tabs on the band's bottom edge (BandTabs)
  const hasTabs = isSection && children != null
  // a profile's tabs (N46)
  const hasSubTabs = tabs != null
  // /akce (#420): an action beside the title and tabs under the lifted motif. It decides three
  // things together (review #421): the big motif moves left of the button (xl), the line ends
  // before its ring, and on a phone the button stays in the band and the corner motif steps aside
  const isActionBesideLiftedMotif = action != null && hasTabs && isMotifAboveTabs
  // the section motif stands left of the action, however wide it is (N41)
  const actionRef = useRef<HTMLDivElement>(null)
  const actionWidth = useWidth(actionRef, isSection && action != null)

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
            )}
          >
            {title}
          </h1>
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
            // the lifted motif moved left of the action (/akce): the line ends before its lime
            // ring, which never sits under text (review #421)
            isActionBesideLiftedMotif && "xl:max-w-2xl",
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
      {isSection ? (
        <SectionMotif
          isAboveTabs={hasTabs && isMotifAboveTabs}
          actionWidth={actionWidth}
        />
      ) : null}
      {/* a phone has the corner motif on the landing page too (Figma A-01 › Motiv loga (návrh 16)) */}
      {/* the landing page keeps it until its big motif shows (lg), the detail until md (review #263) */}
      {isDetail || isHero ? <CornerMotif isUntilLg={isHero} /> : null}
      {/* a section's band on a phone too (#298), above its tabs: the mark and the title are short */}
      {/* every section's action floats on a phone or stays on desktop (N19: /akce's too), so
          the corner's lime ring never sits behind a lime button (review #421) */}
      {(isSection && hasCornerMotif) || hasSubTabs ? (
        <SectionCornerMotif isAboveTabs={hasTabs && isMotifAboveTabs} />
      ) : null}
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

/**
 * The landing page's logo rising from the band's bottom edge on the left (Figma A-01d, A-01pd ›
 * Motiv loga (vychází zespodu)): the faint dots behind the title, the lime ring's arc under the
 * buttons — the panel takes the right side. Decoration — hidden from assistive tech.
 *
 * Smaller between lg and xl: the drawing reaches 580 px right of where the content starts (700 px
 * wide, 120 px of it left of the content), and the column beside the panel is the band's width
 * less the paddings (80), the panel (480) and the gap (64) — 656 px from xl, but only 400 px at
 * lg. At full size the ring and the right dot ran under the panel there, cut off by it. Scaled to
 * 0.68 around the point where the content starts at the buttons' bottom, the drawing reaches
 * 394 px and stays hung from the buttons the same way.
 *
 * Anchored to the buttons, not to the band's bottom: the panel beside them sets the band's
 * height, so a ring hung from the bottom ran through „Zaregistrovat se“ at some widths, and one
 * at the screen's left edge through „Prohlédnout akce“ once the content moved right (#324).
 * As in Figma A-01d: the ring's top 5 px under the buttons (its outer edge is at y 510 of the
 * drawing), its left 160 px right of where the content starts (x 280 of the drawing). The
 * drawing goes on to the ring's bottom and past its left edge; the band cuts it wherever it ends.
 */
function HeroMotif() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 700 930"
      width={700}
      height={930}
      // overflow-visible: the circles go on past the drawing's left edge, the band cuts them at
      // the screen's edge — never a straight cut in the middle of a wide screen
      className="pointer-events-none absolute top-[calc(100%-505px)] -left-30 -z-10 hidden origin-[120px_505px] scale-[0.68] overflow-visible lg:block xl:scale-100"
    >
      <circle
        cx="30"
        cy="260"
        r="210"
        className="fill-hero-pattern"
      />
      <circle
        cx="490"
        cy="260"
        r="210"
        className="fill-hero-pattern"
      />
      <circle
        cx="30"
        cy="720"
        r="210"
        className="fill-hero-pattern"
      />
      <circle
        cx="490"
        cy="720"
        r="206"
        strokeWidth="8"
        className="fill-none stroke-primary"
      />
    </svg>
  )
}

/**
 * On a phone the detail's band has the logo's faint dots in its top-right corner, the ring
 * past the edge (Figma A-05 › Motiv loga (návrh 16)); from `md` the big motif takes over (xl).
 * Decoration — hidden from assistive tech.
 */
function CornerMotif({ isUntilLg = false }: { isUntilLg?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden",
        isUntilLg ? "lg:hidden" : "md:hidden",
      )}
    >
      <svg
        viewBox="0 0 194 194"
        width={194}
        height={194}
        className="absolute -top-4 -right-22"
      >
        <circle
          cx="45"
          cy="45"
          r="45"
          className="fill-on-hero opacity-12"
        />
        <circle
          cx="149"
          cy="45"
          r="45"
          className="fill-on-hero opacity-12"
        />
        <circle
          cx="45"
          cy="149"
          r="45"
          className="fill-on-hero opacity-12"
        />
        <circle
          cx="149"
          cy="149"
          r="43.5"
          strokeWidth="3"
          className="fill-none stroke-primary"
        />
      </svg>
    </div>
  )
}

/**
 * The detail's big logo rising from the band's bottom edge (Figma „Motiv loga (vychází
 * zespodu)“): three faint dots and the lime ring, the missing one. Only from xl, where it stays
 * right of the title and the line as in Figma — narrower, the ring would run under the text.
 * Decoration — hidden from assistive tech.
 */
function LogoMotif() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 mx-auto hidden max-w-7xl overflow-hidden xl:block"
    >
      <svg
        viewBox="0 -298 744 484"
        width={744}
        height={484}
        className="absolute right-4 bottom-0"
      >
        <circle
          cx="180"
          cy="-118"
          r="180"
          className="fill-hero-pattern"
        />
        <circle
          cx="564"
          cy="-118"
          r="180"
          className="fill-hero-pattern"
        />
        <circle
          cx="180"
          cy="266"
          r="180"
          className="fill-hero-pattern"
        />
        <circle
          cx="564"
          cy="266"
          r="176.5"
          strokeWidth="7"
          className="fill-none stroke-primary"
        />
      </svg>
    </div>
  )
}

/** The four circles of the logo in a box of `size`: three faint dots and the lime ring. */
function MotifCircles({ size, gap, stroke }: { size: number; gap: number; stroke: number }) {
  const r = size / 2
  const far = size + gap + r
  return (
    <>
      <circle
        cx={r}
        cy={r}
        r={r}
        className="fill-hero-pattern"
      />
      <circle
        cx={far}
        cy={r}
        r={r}
        className="fill-hero-pattern"
      />
      <circle
        cx={r}
        cy={far}
        r={r}
        className="fill-hero-pattern"
      />
      <circle
        cx={far}
        cy={far}
        r={r - stroke / 2}
        strokeWidth={stroke}
        className="fill-none stroke-primary"
      />
    </>
  )
}

/**
 * A section band's logo motif on desktop (N41, Figma C-01d › Motiv loga (vychází zespodu)):
 * 235 px circles rising from the band's bottom edge, 67 px of the lower row showing, the ring
 * 20 px left of the band's action — wherever its width puts it — or at the content's right edge.
 * The faint dots may lie behind the line, the lime ring never under text. Only from xl, where
 * the title and its line stay clear of the ring. Decoration — hidden from assistive tech.
 */
function SectionMotif({
  isAboveTabs,
  actionWidth,
}: {
  /** It rises from the tabs' top line, so no quick pick runs under it (/akce, #298). */
  isAboveTabs: boolean
  actionWidth: number
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        // bottom-band-tabs: the height of BandTabsItem, the same token
        "pointer-events-none absolute inset-x-0 top-0 hidden overflow-hidden xl:block",
        isAboveTabs ? "bottom-band-tabs" : "bottom-0",
      )}
    >
      <div className="relative mx-auto h-full max-w-7xl px-10">
        <svg
          viewBox="0 0 484 484"
          width={484}
          height={484}
          className="absolute -bottom-42"
          style={{ right: 40 + (actionWidth > 0 ? actionWidth + 20 : 0) }}
        >
          <MotifCircles
            size={235}
            gap={14}
            stroke={5}
          />
        </svg>
      </div>
    </div>
  )
}

/**
 * A section band's motif on a phone (N41, Figma C-01 › Motiv loga (nad záložkami)): the whole
 * logo, small, in the bottom right corner — 34 px dots, the ring 60 % above the band's edge, so
 * the cut reads as meant. Under 360 px it would reach a long title, so it hides.
 */
function SectionCornerMotif({
  isAboveTabs,
}: {
  /** /akce: six quick picks scroll on a phone, so it ends above them (#298). */
  isAboveTabs: boolean
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-x-0 top-0 overflow-hidden max-xs:hidden md:hidden",
        isAboveTabs ? "bottom-band-tabs" : "bottom-0",
      )}
    >
      <svg
        viewBox="0 0 71 71"
        width={71}
        height={71}
        className="absolute right-4 -bottom-3.5"
      >
        <MotifCircles
          size={34}
          gap={3}
          stroke={2}
        />
      </svg>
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
