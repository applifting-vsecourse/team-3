import { LOGO_DOTS, LOGO_GRID, LOGO_ON_HERO } from "@/components/Logo/logoGeometry"

import { wrapLines, type ShareCardText } from "@/features/events/lib/shareCard"

/**
 * The share images (DESIGN.md › Share sheet), drawn in the browser on a canvas: a 9:16 story,
 * a square post, and a „sticker“ — the card alone on a transparent background, to put over
 * one's own photo in a story. Strava's pattern; HobbyHub's band, type and logo.
 */
export type ShareImageKind = "story" | "square" | "sticker"

export const SHARE_IMAGE_KINDS: readonly ShareImageKind[] = ["story", "square", "sticker"]

export const SHARE_IMAGE_SIZE: Record<ShareImageKind, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
  sticker: { width: 1080, height: 1080 },
}

type Palette = {
  hero: string
  onHero: string
  onHeroMuted: string
  heroPattern: string
  primary: string
  primaryForeground: string
}

type Fonts = { heading: string; sans: string }

/** The colours and faces from the tokens in global.css — the canvas never has its own. */
function readTheme(): { palette: Palette; fonts: Fonts } {
  const style = getComputedStyle(document.documentElement)
  const token = (name: string) => style.getPropertyValue(`--${name}`).trim()
  return {
    palette: {
      hero: token("hero"),
      onHero: token("on-hero"),
      onHeroMuted: token("on-hero-muted"),
      heroPattern: token("hero-pattern"),
      primary: token("primary"),
      primaryForeground: token("primary-foreground"),
    },
    fonts: { heading: token("font-heading"), sans: token("font-sans") },
  }
}

/**
 * The web fonts are loaded on demand, the Czech letters (latin-ext) as a subset of their own;
 * a canvas that draws before them falls back to the system face for good.
 */
async function loadFonts(fonts: Fonts, text: string): Promise<void> {
  if (!("fonts" in document)) return
  await Promise.all(
    [`800 96px ${fonts.heading}`, `400 44px ${fonts.sans}`, `600 44px ${fonts.sans}`].map((font) =>
      document.fonts.load(font, text).catch(() => []),
    ),
  )
}

/**
 * The event's photo for the image, or undefined when it can't be had. Loaded as CORS, so an
 * image from another origin either comes with permission or not at all — a canvas with a
 * foreign picture in it can't be exported (`toBlob` throws), which `renderShareImage` catches.
 */
export function loadPhoto(src: string | undefined): Promise<HTMLImageElement | undefined> {
  if (!src) return Promise.resolve(undefined)
  return new Promise((resolve) => {
    const image = new Image()
    image.crossOrigin = "anonymous"
    image.decoding = "async"
    image.onload = () => resolve(image)
    image.onerror = () => resolve(undefined)
    image.src = src
  })
}

/**
 * Draws one share image and returns it as a PNG, or null where the browser has no canvas.
 * A photo that taints the canvas is dropped and the image drawn without it.
 */
export async function renderShareImage(
  kind: ShareImageKind,
  text: ShareCardText,
  photo?: HTMLImageElement,
): Promise<Blob | null> {
  const { palette, fonts } = readTheme()
  await loadFonts(fonts, Object.values(text).join(" "))
  const { width, height } = SHARE_IMAGE_SIZE[kind]
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")
  if (!context) return null
  const draw = (withPhoto?: HTMLImageElement) => {
    context.clearRect(0, 0, width, height)
    new CardPainter(context, palette, fonts).paint(kind, text, withPhoto)
  }
  draw(photo)
  try {
    return await toPng(canvas)
  } catch {
    if (!photo) return null
    // a tainted canvas (a photo without CORS): the image without the photo
    draw(undefined)
    return toPng(canvas).catch(() => null)
  }
}

function toPng(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(resolve, "image/png")
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })
}

type Layout = { padding: number; scale: number; titleLines: number }

const LAYOUT: Record<ShareImageKind, Layout> = {
  story: { padding: 88, scale: 1, titleLines: 3 },
  square: { padding: 72, scale: 0.8, titleLines: 2 },
  sticker: { padding: 72, scale: 0.85, titleLines: 3 },
}

/** Everything the three images draw, in the band's colours. */
class CardPainter {
  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly palette: Palette,
    private readonly fonts: Fonts,
  ) {}

  paint(kind: ShareImageKind, text: ShareCardText, photo?: HTMLImageElement) {
    const { width, height } = SHARE_IMAGE_SIZE[kind]
    const layout = LAYOUT[kind]
    if (kind === "sticker") {
      this.paintSticker(text, width, height, layout)
      return
    }
    const { padding: pad, scale } = layout
    const ctx = this.context
    ctx.fillStyle = this.palette.hero
    ctx.fillRect(0, 0, width, height)

    // the photo, or the logo's motif where there is none
    const photoHeight = kind === "story" ? 820 : 300
    const photoBox = { x: pad, y: pad, w: width - 2 * pad, h: photoHeight }
    if (photo) this.photo(photo, photoBox, 48 * scale)
    else this.motif(photoBox)

    this.details(text, pad, pad + photoHeight + 64 * scale, width - 2 * pad, layout)

    // the app and the link at the bottom
    const footerSize = 44 * scale
    const urlSize = 36 * scale
    const urlY = height - pad
    const logoY = urlY - urlSize - 40 * scale
    this.brand(pad, logoY, footerSize)
    ctx.font = `500 ${urlSize}px ${this.fonts.sans}`
    ctx.fillStyle = this.palette.onHeroMuted
    ctx.textBaseline = "alphabetic"
    // a long link is squeezed to the width rather than cut
    ctx.fillText(text.shortUrl, pad, urlY, width - 2 * pad)
  }

  /** The card alone, on transparent: a rounded piece of the band, as tall as its text. */
  private paintSticker(text: ShareCardText, width: number, height: number, layout: Layout) {
    const { padding: pad, scale } = layout
    const ctx = this.context
    const innerWidth = width - 4 * pad
    // measure first: the card is as tall as what it holds
    const brandHeight = 56 * scale
    const detailsHeight = this.details(text, 0, 0, innerWidth, layout, false)
    const cardHeight = pad + brandHeight + 48 * scale + detailsHeight + pad
    const top = Math.max(0, (height - cardHeight) / 2)
    ctx.fillStyle = this.palette.hero
    ctx.beginPath()
    ctx.roundRect(pad, top, width - 2 * pad, cardHeight, 64)
    ctx.fill()
    const x = 2 * pad
    this.brand(x, top + pad + brandHeight / 2, 44 * scale)
    this.details(text, x, top + pad + brandHeight + 48 * scale, innerWidth, layout)
  }

  /**
   * The activity, the title, when, where and how full, from `top` down; returns the height used.
   * With `isDrawn` false it only measures.
   */
  private details(
    text: ShareCardText,
    x: number,
    top: number,
    maxWidth: number,
    { scale, titleLines }: Layout,
    isDrawn = true,
  ): number {
    const ctx = this.context
    const { palette, fonts } = this
    let y = top
    const line = (content: string, font: string, color: string, size: number, gap: number) => {
      y += size
      if (isDrawn) {
        ctx.font = font
        ctx.fillStyle = color
        ctx.textBaseline = "alphabetic"
        ctx.fillText(content, x, y, maxWidth)
      }
      y += gap
    }

    const activitySize = 44 * scale
    line(
      text.activity,
      `600 ${activitySize}px ${fonts.sans}`,
      palette.onHeroMuted,
      activitySize,
      28 * scale,
    )

    const titleSize = 104 * scale
    const titleFont = `800 ${titleSize}px ${fonts.heading}`
    ctx.font = titleFont
    const title = wrapLines(text.title, maxWidth, (l) => ctx.measureText(l).width, titleLines)
    for (const [index, titleLine] of title.entries()) {
      line(titleLine, titleFont, palette.onHero, titleSize * (index === 0 ? 0.9 : 1.02), 0)
    }
    y += 40 * scale

    const whenSize = 48 * scale
    line(text.when, `600 ${whenSize}px ${fonts.sans}`, palette.onHero, whenSize, 20 * scale)
    const placeSize = 44 * scale
    line(text.place, `400 ${placeSize}px ${fonts.sans}`, palette.onHeroMuted, placeSize, 40 * scale)

    const pillSize = 44 * scale
    const pillHeight = 88 * scale
    if (isDrawn) this.pill(text, x, y, pillSize, pillHeight)
    y += pillHeight
    return y - top
  }

  /** How full the event is, as the status badge: lime while people are missing, else outlined. */
  private pill(text: ShareCardText, x: number, top: number, size: number, height: number) {
    const ctx = this.context
    ctx.font = `600 ${size}px ${this.fonts.sans}`
    const width = ctx.measureText(text.occupancy).width + height
    const isMissing = text.occupancyState === "missing"
    ctx.beginPath()
    ctx.roundRect(x, top, width, height, height / 2)
    if (isMissing) {
      ctx.fillStyle = this.palette.primary
      ctx.fill()
    } else {
      ctx.strokeStyle = this.palette.onHeroMuted
      ctx.lineWidth = 3
      ctx.stroke()
    }
    ctx.fillStyle = isMissing ? this.palette.primaryForeground : this.palette.onHero
    ctx.textBaseline = "middle"
    ctx.fillText(text.occupancy, x + height / 2, top + height / 2 + size * 0.04)
  }

  /** The photo cropped to cover the box, with the cards' colour grade (DESIGN.md › Event card). */
  private photo(
    image: HTMLImageElement,
    box: { x: number; y: number; w: number; h: number },
    radius: number,
  ) {
    const ctx = this.context
    const ratio = Math.max(box.w / image.naturalWidth, box.h / image.naturalHeight)
    const sw = box.w / ratio
    const sh = box.h / ratio
    const sx = (image.naturalWidth - sw) / 2
    const sy = (image.naturalHeight - sh) / 2
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(box.x, box.y, box.w, box.h, radius)
    ctx.clip()
    ctx.filter = "saturate(0.86) contrast(1.1)"
    ctx.drawImage(image, sx, sy, sw, sh, box.x, box.y, box.w, box.h)
    ctx.restore()
  }

  /** Without a photo: the logo's motif, big, in `hero-pattern` with the lime ring (the band's). */
  private motif(box: { x: number; y: number; w: number; h: number }) {
    const size = Math.min(box.w, box.h) * 0.7
    this.mark(
      box.x + (box.w - size) / 2,
      box.y + (box.h - size) / 2,
      size,
      this.palette.heroPattern,
    )
  }

  /** The mark and „HobbyHub“, centred on `centerY`. */
  private brand(x: number, centerY: number, size: number) {
    const ctx = this.context
    const markSize = size * 1.3
    this.mark(x, centerY - markSize / 2, markSize, this.palette.onHero)
    ctx.font = `800 ${size}px ${this.fonts.heading}`
    ctx.fillStyle = this.palette.onHero
    ctx.textBaseline = "middle"
    ctx.fillText("HobbyHub", x + markSize + size * 0.4, centerY)
  }

  /** The logo mark on the band (`LogoMark isOnHero`): dots in `dotColor`, the ring lime. */
  private mark(x: number, y: number, size: number, dotColor: string) {
    const ctx = this.context
    const unit = size / LOGO_GRID
    ctx.fillStyle = dotColor
    for (const [cx, cy] of LOGO_DOTS) {
      ctx.beginPath()
      ctx.arc(x + cx * unit, y + cy * unit, LOGO_ON_HERO.dotRadius * unit, 0, Math.PI * 2)
      ctx.fill()
    }
    const { ring } = LOGO_ON_HERO
    ctx.beginPath()
    ctx.arc(x + ring.cx * unit, y + ring.cy * unit, ring.r * unit, 0, Math.PI * 2)
    ctx.strokeStyle = this.palette.primary
    ctx.lineWidth = ring.strokeWidth * unit
    ctx.stroke()
  }
}
