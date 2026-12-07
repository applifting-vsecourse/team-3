import { useCallback, useId, useRef, useState, type ComponentType, type KeyboardEvent } from "react"
import {
  CircleFadingPlus,
  Copy,
  Download,
  Ellipsis,
  Link,
  Mail,
  MessageCircle,
  MessageSquareText,
  MessagesSquare,
  Send,
  ThumbsUp,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"

import type { ShareImage } from "@/features/events/hooks/useShareImages"
import {
  canShareFiles,
  canShareLink,
  copyLink,
  downloadBlob,
  openAppOrWeb,
  shareImageWithLink,
  shareLink,
  shareTargetIds,
  shareTargets,
  shareToStory,
  type SharePlatform,
  type ShareTargetId,
} from "@/features/events/lib/shareActions"

export type ShareContent = {
  title: string
  /** The message sent with the link: „Volejbal na Pankráci – pá 23. 10. · 17:30, … Přidáš se?“ */
  message: string
  url: string
  /** Undefined while they are drawn; empty where the browser can't draw them. */
  images: ShareImage[] | undefined
}

type ShareEventSheetProps = ShareContent & {
  /** A phone's targets (the apps) or a computer's (the web pages); see `shareTargetIds`. */
  platform: SharePlatform
}

/**
 * What the share sheet holds (DESIGN.md › Share sheet), Strava's „Share Activity“: the images in
 * a carousel with dots, then „Sdílet do“ — round targets with their names. The image a target
 * sends is the one in view. On a computer the link to copy comes first, in its field.
 */
export function ShareEventSheet({ platform, title, message, url, images }: ShareEventSheetProps) {
  const [current, setCurrent] = useState(0)
  const image = images?.[Math.min(current, images.length - 1)]
  const canShareImage = image !== undefined && canShareFiles(image.file)
  const targets = shareTargetIds(platform, {
    hasImage: image !== undefined,
    canShareLink: canShareLink(),
    canShareImage,
  })

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <ShareCarousel
        images={images}
        current={current}
        onCurrentChange={setCurrent}
      />
      {platform === "desktop" ? <CopyLinkField url={url} /> : null}
      <ShareTargets
        targets={targets}
        image={image}
        title={title}
        message={message}
        url={url}
        platform={platform}
        isImageLinkOnly={image !== undefined && !canShareImage}
        isSendBeside={targets.includes("send")}
      />
    </div>
  )
}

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
function ShareCarousel({ images, current, onCurrentChange }: ShareCarouselProps) {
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

/** Desktop: the link to see and select, and the button that copies it — the dialog's primary. */
function CopyLinkField({ url }: { url: string }) {
  const id = useId()
  return (
    <div className="flex items-end gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Label htmlFor={id}>Odkaz na akci</Label>
        <Input
          id={id}
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
        />
      </div>
      <Button onClick={() => void copyLink(url)}>
        <Copy />
        Kopírovat odkaz
      </Button>
    </div>
  )
}

type ShareTargetsProps = Omit<ShareContent, "images"> & {
  targets: ShareTargetId[]
  image: ShareImage | undefined
  platform: SharePlatform
  /** The system's sheet can't take the file: the apps below send the link, not the picture. */
  isImageLinkOnly: boolean
  /** „Poslat s obrázkem“ beside app links that send text only. */
  isSendBeside: boolean
}

type Target = { icon: ComponentType<{ className?: string }>; label: string } & (
  { href: string; onClick?: never } | { onClick: () => void; href?: never }
)

/** „Sdílet do“: Strava's grid of round targets, four in a row. */
function ShareTargets({
  targets,
  image,
  title,
  message,
  url,
  platform,
  isImageLinkOnly,
  isSendBeside,
}: ShareTargetsProps) {
  const headingId = useId()
  const target = (id: ShareTargetId): Target | null => {
    switch (id) {
      case "send":
        return image
          ? {
              icon: Send,
              label: "Poslat s obrázkem",
              onClick: () =>
                void shareImageWithLink({ file: image.file, title, text: message, url }),
            }
          : null
      case "story":
        return image
          ? {
              icon: CircleFadingPlus,
              label: "Do příběhu",
              onClick: () => void shareToStory(image.file),
            }
          : null
      case "whatsApp":
        return {
          icon: MessageCircle,
          label: "WhatsApp",
          href:
            platform === "mobile"
              ? shareTargets.whatsApp(message, url)
              : shareTargets.whatsAppWeb(message, url),
        }
      case "messenger":
        return {
          icon: MessagesSquare,
          label: "Messenger",
          onClick: () => openAppOrWeb(shareTargets.messenger(url), shareTargets.facebook(url)),
        }
      case "sms":
        return { icon: MessageSquareText, label: "Zprávy", href: shareTargets.sms(message, url) }
      case "facebook":
        return { icon: ThumbsUp, label: "Facebook", href: shareTargets.facebook(url) }
      case "copy":
        return { icon: Link, label: "Kopírovat odkaz", onClick: () => void copyLink(url) }
      case "download":
        return image
          ? {
              icon: Download,
              label: "Stáhnout obrázek",
              onClick: () => downloadBlob(image.file, image.file.name),
            }
          : null
      case "more":
        return {
          icon: Ellipsis,
          label: "Další",
          onClick: () => void shareLink({ title, text: message, url }),
        }
      case "email":
        return { icon: Mail, label: "E-mail", href: shareTargets.email(title, message, url) }
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3"
    >
      <h3
        id={headingId}
        className="text-sm font-semibold"
      >
        Sdílet do
      </h3>
      <ul className="grid grid-cols-4 gap-x-1 gap-y-3">
        {targets.map((id) => {
          const item = target(id)
          return item ? (
            <li
              key={id}
              className="flex justify-center"
            >
              <RoundAction {...item} />
            </li>
          ) : null
        })}
      </ul>
      {isImageLinkOnly ? (
        <p className="text-caption text-muted-foreground">
          Tenhle prohlížeč neumí poslat obrázek přímo. Aplikace výše pošlou odkaz s textem, obrázek
          si stáhni a přilož.
        </p>
      ) : isSendBeside ? (
        <p className="text-caption text-muted-foreground">
          {platform === "mobile"
            ? "WhatsApp, Messenger, Zprávy a Facebook pošlou jen odkaz s textem."
            : "WhatsApp, Facebook a e-mail pošlou jen odkaz s textem."}{" "}
          Obrázek pošleš přes „Poslat s obrázkem“.
        </p>
      ) : null}
    </section>
  )
}

/**
 * One target (Strava's row): a round icon with its name under it. The button is the whole
 * column — the circle is its picture, so the button keeps the kit's radius. A web page opens in
 * a new tab; an app's link (`sms:`, `mailto:`) in place.
 */
function RoundAction({ icon: Icon, label, onClick, href }: Target) {
  const content = (
    <>
      <span
        aria-hidden
        className="flex size-12 items-center justify-center rounded-full border border-control-border bg-card text-foreground"
      >
        <Icon className="size-5" />
      </span>
      {label}
    </>
  )
  const className =
    "h-auto w-full max-w-20 flex-col gap-2 px-0 py-2 text-center text-xs leading-tight font-medium whitespace-normal"
  if (href) {
    const isWeb = href.startsWith("https:")
    return (
      <Button
        variant="ghost"
        className={className}
        asChild
      >
        <a
          href={href}
          {...(isWeb ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {content}
        </a>
      </Button>
    )
  }
  return (
    <Button
      variant="ghost"
      className={className}
      onClick={onClick}
    >
      {content}
    </Button>
  )
}
