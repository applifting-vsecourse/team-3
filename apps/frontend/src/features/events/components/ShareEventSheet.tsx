import { useId, useState, type ComponentType, type ReactNode } from "react"
import { Copy, Download, Ellipsis, Link, MessageCircle, Share } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { edgeFadeClass, useEdgeFade } from "@/lib/useEdgeFade"
import { cn } from "@/lib/utils"

import type { ShareImage } from "@/features/events/hooks/useShareImages"
import type { ShareImageKind } from "@/features/events/lib/drawShareCard"
import {
  canShareFiles,
  canShareLink,
  copyLink,
  downloadBlob,
  shareImageFile,
  shareLink,
  shareTargets,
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
  /** The phone's round actions (Strava's sheet), or desktop's buttons and the link to copy. */
  layout: "sheet" | "dialog"
}

/**
 * What the share sheet holds (DESIGN.md › Share sheet), in a bottom sheet on a phone and in a
 * dialog on desktop: the images to pick from, then the ways to send the event on.
 */
export function ShareEventSheet({ layout, title, message, url, images }: ShareEventSheetProps) {
  const [picked, setPicked] = useState<ShareImageKind>("story")
  const image = images?.find((item) => item.kind === picked) ?? images?.[0]

  const picker = (
    <ShareImagePicker
      images={images}
      picked={image?.kind}
      onPick={setPicked}
    />
  )

  if (layout === "dialog") {
    return (
      <div className="flex min-w-0 flex-col gap-6">
        {picker}
        <CopyLinkField url={url} />
        <div className="flex flex-wrap gap-2">
          {image ? (
            <Button
              variant="outline"
              onClick={() => downloadBlob(image.file, image.file.name)}
            >
              <Download />
              Stáhnout obrázek
            </Button>
          ) : null}
          <ExternalShareLink href={shareTargets.whatsApp(message, url)}>WhatsApp</ExternalShareLink>
          <ExternalShareLink href={shareTargets.facebook(url)}>Facebook</ExternalShareLink>
          <ExternalShareLink href={shareTargets.x(message, url)}>X</ExternalShareLink>
          <Button
            variant="outline"
            asChild
          >
            <a href={shareTargets.email(title, message, url)}>E-mail</a>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {picker}
      <ul
        aria-label="Kam sdílet"
        className="flex justify-between gap-1"
      >
        {image && canShareFiles(image.file) ? (
          <li>
            <RoundAction
              icon={Share}
              label="Sdílet obrázek"
              onClick={() => void shareImageFile(image.file, { title, text: `${message} ${url}` })}
            />
          </li>
        ) : null}
        {image ? (
          <li>
            <RoundAction
              icon={Download}
              label="Uložit obrázek"
              onClick={() => downloadBlob(image.file, image.file.name)}
            />
          </li>
        ) : null}
        <li>
          <RoundAction
            icon={Link}
            label="Kopírovat odkaz"
            onClick={() => void copyLink(url)}
          />
        </li>
        <li>
          <RoundAction
            icon={MessageCircle}
            label="WhatsApp"
            href={shareTargets.whatsApp(message, url)}
          />
        </li>
        {canShareLink() ? (
          <li>
            <RoundAction
              icon={Ellipsis}
              label="Další…"
              onClick={() => void shareLink({ title, text: message, url })}
            />
          </li>
        ) : null}
      </ul>
    </div>
  )
}

type ShareImagePickerProps = {
  images: ShareImage[] | undefined
  picked: ShareImageKind | undefined
  onPick: (kind: ShareImageKind) => void
}

/**
 * The images side by side, scrolled sideways on a phone (Strava's carousel); the picked one
 * is what „Sdílet obrázek“ and „Uložit obrázek“ send. A single-choice group, so the arrow keys
 * move between them and a screen reader hears which one is picked.
 */
function ShareImagePicker({ images, picked, onPick }: ShareImagePickerProps) {
  const [stripRef, fade] = useEdgeFade<HTMLDivElement>()
  if (!images) {
    return (
      <div
        role="status"
        className="flex gap-3"
      >
        <span className="sr-only">Připravujeme obrázky…</span>
        <Skeleton className="h-56 w-32 rounded-xl" />
        <Skeleton className="size-56 rounded-xl" />
      </div>
    )
  }
  if (images.length === 0) return null
  return (
    <ToggleGroup
      ref={stripRef}
      type="single"
      spacing={3}
      value={picked}
      // a click on the picked one keeps it picked: there is always an image to send
      onValueChange={(value) => value && onPick(value as ShareImageKind)}
      aria-label="Obrázek ke sdílení"
      // vaul would take a sideways swipe for dragging the sheet
      data-vaul-no-drag
      className={cn(
        "w-full max-w-full snap-x snap-mandatory scroll-px-8 [scrollbar-width:none] justify-start overflow-x-auto overflow-y-hidden rounded-none [&::-webkit-scrollbar]:hidden",
        fade && edgeFadeClass[fade],
      )}
    >
      {images.map((image) => (
        <ToggleGroupItem
          key={image.kind}
          value={image.kind}
          className="h-auto snap-start flex-col items-center gap-2 rounded-xl border-2 border-transparent p-1 text-caption text-muted-foreground hover:bg-transparent data-[state=on]:border-foreground data-[state=on]:bg-transparent data-[state=on]:text-foreground"
        >
          <img
            src={image.url}
            width={image.width}
            height={image.height}
            alt=""
            className={cn("h-56 w-auto rounded-lg", image.kind === "sticker" && "checkerboard")}
          />
          {image.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Desktop: the link to see and select, and the button that copies it. */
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

function ExternalShareLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Button
      variant="outline"
      asChild
    >
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
      >
        {children}
      </a>
    </Button>
  )
}

type RoundActionProps = {
  icon: ComponentType<{ className?: string }>
  label: string
} & ({ onClick: () => void; href?: never } | { href: string; onClick?: never })

/**
 * A phone's share action (Strava's row): a round icon with its name under it. The button is
 * the whole column — the circle is its picture, so the button keeps the kit's radius.
 */
function RoundAction({ icon: Icon, label, onClick, href }: RoundActionProps) {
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
    "h-auto w-16 flex-col gap-2 px-0 py-2 text-center text-xs leading-tight font-medium whitespace-normal"
  if (href) {
    return (
      <Button
        variant="ghost"
        className={className}
        asChild
      >
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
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
