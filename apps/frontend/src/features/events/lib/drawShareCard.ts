import { LOGO_DOTS, LOGO_GRID, LOGO_ON_HERO } from "@/components/Logo/logoGeometry"

import {
  shareStats,
  wrapLines,
  type ShareCardText,
  type ShareDateTile,
} from "@/features/events/lib/shareCard"

/**
 * The share images (DESIGN.md › Share sheet), drawn in the browser on a canvas — Strava's
 * „Share Activity“ for an event:
 * - `sticker` („Nálepka“): transparent, the text alone in cream with a soft shadow, stacked and
 *   centred (label over value, as Strava's Distance / Elev Gain / Time) — to lay over one's own
 *   photo in a story;
 * - `story` („Story 9:16“): the photo full bleed under a dark gradient, the big date tile, the
 *   title, where, how full, the logo and the short link;
 * - `card` („Karta“, 4:5): the map around the place (OpenStreetMap, as the detail's map) or the
 *   photo, then the band with the title and a row of stats.
 */
export type ShareImageKind = "sticker" | "story" | "card"

export const SHARE_IMAGE_KINDS: readonly ShareImageKind[] = ["sticker", "story", "card"]

export const SHARE_IMAGE_SIZE: Record<ShareImageKind, { width: number; height: number }> = {
  sticker: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
  card: { width: 1080, height: 1350 },
}

/** What a picture adds to the text; each one may be missing, the images then do without. */
export type ShareAssets = {
  photo?: HTMLImageElement
  map?: MapSnippet
  /** The category's icon, cream (`categoryIconDataUrl`). */
  icon?: HTMLImageElement
}

type Palette = {
  hero: string
  onHero: string
  onHeroMuted: string
  heroPattern: string
  primary: string
  primaryForeground: string
  secondary: string
  secondaryForeground: string
  tileBorder: string
  card: string
  foreground: string
}

type Fonts = { heading: string; sans: string }

type Theme = { palette: Palette; fonts: Fonts }

/** The colours and faces from the tokens in global.css — the canvas never has its own. */
export function readTheme(): Theme {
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
      secondary: token("secondary"),
      secondaryForeground: token("secondary-foreground"),
      tileBorder: token("tile-border"),
      card: token("card"),
      foreground: token("foreground"),
    },
    fonts: { heading: token("font-heading"), sans: token("font-sans") },
  }
}

/** A token's hex colour with an alpha, for the gradient and the shadow; other colours as they are. */
export function withAlpha(color: string, alpha: number): string {
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(color)?.[1]
  if (!hex) return color
  const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join("") : hex
  const [r, g, b] = [0, 2, 4].map((at) => Number.parseInt(full.slice(at, at + 2), 16))
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/**
 * The web fonts are loaded on demand, the Czech letters (latin-ext) as a subset of their own;
 * a canvas that draws before them falls back to the system face for good.
 */
export async function loadFonts(fonts: Fonts, text: string): Promise<void> {
  if (!("fonts" in document)) return
  await Promise.all(
    [
      `800 96px ${fonts.heading}`,
      `400 44px ${fonts.sans}`,
      `600 44px ${fonts.sans}`,
      `700 44px ${fonts.sans}`,
    ].map((font) => document.fonts.load(font, text).catch(() => [])),
  )
}

/**
 * A picture for the canvas, or undefined when it can't be had. Loaded as CORS: our own
 * /api/images and the bundled photos are same-origin, the map's tiles allow it; a picture
 * without permission would taint the canvas, which `renderShareImage` catches.
 */
export function loadImage(src: string | undefined): Promise<HTMLImageElement | undefined> {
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

export const MAP_ZOOM = 15
const TILE = 256

export type MapTile = { x: number; y: number; z: number; dx: number; dy: number }

/**
 * The OpenStreetMap tiles (Web Mercator) that cover a `width` × `height` px view centred on the
 * place, and where each one goes in it. Pure, so the arithmetic is tested.
 */
export function mapTiles(
  lat: number,
  lng: number,
  zoom: number,
  width: number,
  height: number,
): MapTile[] {
  const count = 2 ** zoom
  const latRad = (lat * Math.PI) / 180
  const centerX = ((lng + 180) / 360) * count * TILE
  const centerY =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * count * TILE
  const left = centerX - width / 2
  const top = centerY - height / 2
  const tiles: MapTile[] = []
  for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height - 1) / TILE); ty++) {
    if (ty < 0 || ty >= count) continue
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + width - 1) / TILE); tx++) {
      tiles.push({
        x: ((tx % count) + count) % count,
        y: ty,
        z: zoom,
        dx: tx * TILE - left,
        dy: ty * TILE - top,
      })
    }
  }
  return tiles
}

/** The detail's map uses the same server (`MapView`). */
export const mapTileUrl = ({ x, y, z }: MapTile): string =>
  `https://tile.openstreetmap.org/${z}/${x}/${y}.png`

export type MapSnippet = {
  width: number
  height: number
  tiles: { image: HTMLImageElement; dx: number; dy: number }[]
}

/** The map around the place for the card (half its size, drawn 2×), or undefined offline. */
export async function loadMapSnippet(
  lat: number,
  lng: number,
  width = 540,
  height = 405,
): Promise<MapSnippet | undefined> {
  const tiles = mapTiles(lat, lng, MAP_ZOOM, width, height)
  const images = await Promise.all(tiles.map((tile) => loadImage(mapTileUrl(tile))))
  if (images.some((image) => !image)) return undefined
  return {
    width,
    height,
    tiles: tiles.map(({ dx, dy }, index) => ({ image: images[index]!, dx, dy })),
  }
}

/**
 * Draws one share image and returns it as a PNG, or null where the browser has no canvas.
 * A picture that taints the canvas is dropped and the image drawn without it.
 */
export async function renderShareImage(
  kind: ShareImageKind,
  text: ShareCardText,
  assets: ShareAssets = {},
): Promise<Blob | null> {
  const theme = readTheme()
  // every letter the image will draw, so the font's subsets with them are in
  const letters = [text.activity, text.title, text.when, text.place, text.occupancy, text.shortUrl]
  await loadFonts(
    theme.fonts,
    `${letters.filter(Boolean).join(" ")} HobbyHub Kdy Kde Parta Skupina`,
  )
  const { width, height } = SHARE_IMAGE_SIZE[kind]
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")
  if (!context) return null
  // all the pictures, then without the photo and the map, then without the icon too
  const attempts: ShareAssets[] = [assets, { icon: assets.icon }, {}]
  for (const attempt of attempts) {
    context.clearRect(0, 0, width, height)
    new SharePainter(context, theme).paint(kind, text, attempt)
    try {
      return await toPng(canvas)
    } catch {
      // a tainted canvas: the next attempt has fewer pictures
    }
  }
  return null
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

type Box = { x: number; y: number; w: number; h: number }

/** A piece of a layout: how tall it is, and how it draws from `top`. */
type Block = { height: number; draw: (top: number) => void }

const stack = (blocks: Block[]): number => blocks.reduce((sum, block) => sum + block.height, 0)

function drawStack(blocks: Block[], top: number) {
  let y = top
  for (const block of blocks) {
    block.draw(y)
    y += block.height
  }
}

const gap = (height: number): Block => ({ height, draw: () => undefined })

/** Everything the three images draw, from the tokens. */
class SharePainter {
  private readonly palette: Palette
  private readonly fonts: Fonts

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    { palette, fonts }: Theme,
  ) {
    this.palette = palette
    this.fonts = fonts
  }

  paint(kind: ShareImageKind, text: ShareCardText, assets: ShareAssets) {
    const { width, height } = SHARE_IMAGE_SIZE[kind]
    if (kind === "sticker") this.sticker(text, assets, width, height)
    else if (kind === "story") this.story(text, assets, width, height)
    else this.card(text, assets, width, height)
  }

  /** Strava's transparent sticker: no background, cream text with a shadow, centred. */
  private sticker(text: ShareCardText, { icon }: ShareAssets, width: number, height: number) {
    const ctx = this.ctx
    const { palette, fonts } = this
    const pad = 96
    const maxWidth = width - 2 * pad
    const center = width / 2
    ctx.save()
    // legible over any photo: a soft shadow from the band's colour
    ctx.shadowColor = withAlpha(palette.hero, 0.6)
    ctx.shadowBlur = 24
    ctx.shadowOffsetY = 2

    const blocks: Block[] = []
    if (icon) {
      const size = 128
      blocks.push(
        { height: size, draw: (top) => ctx.drawImage(icon, center - size / 2, top, size, size) },
        gap(28),
      )
    }
    blocks.push(
      this.line(
        text.activity,
        `600 44px ${fonts.sans}`,
        palette.onHero,
        center,
        maxWidth,
        "center",
      ),
      gap(20),
    )
    blocks.push(...this.title(text.title, 96, 3, center, maxWidth, "center"), gap(64))
    for (const stat of shareStats(text)) {
      blocks.push(
        this.line(stat.label, `500 36px ${fonts.sans}`, palette.onHero, center, maxWidth, "center"),
        gap(12),
      )
      if (stat.label === "Parta" && text.occupancyState === "missing") {
        // the lime pill: Strava's orange route, the one accent
        blocks.push(this.pill(stat.value, 52, 96, center, "center", true))
      } else {
        blocks.push(
          this.line(
            stat.value,
            `700 60px ${fonts.sans}`,
            palette.onHero,
            center,
            maxWidth,
            "center",
          ),
        )
      }
      blocks.push(gap(48))
    }
    blocks.pop()
    const brandSize = 48
    const brandSpace = pad + brandSize * 1.3 + 64
    drawStack(blocks, Math.max(pad, (height - brandSpace - stack(blocks)) / 2))
    this.brand(center, height - pad - (brandSize * 1.3) / 2, brandSize, palette.onHero, "center")
    ctx.restore()
  }

  /** 9:16: the photo full bleed, a dark gradient, the logo on top, the event at the bottom. */
  private story(text: ShareCardText, { photo }: ShareAssets, width: number, height: number) {
    const ctx = this.ctx
    const { palette, fonts } = this
    const pad = 88
    const maxWidth = width - 2 * pad
    ctx.fillStyle = palette.hero
    ctx.fillRect(0, 0, width, height)
    if (photo) this.cover(photo, { x: 0, y: 0, w: width, h: height }, 0)
    else this.motif({ x: 0, y: 160, w: width, h: 900 })

    // the logo on top and the text at the bottom stay legible on any photo
    const topShade = ctx.createLinearGradient(0, 0, 0, 420)
    topShade.addColorStop(0, withAlpha(palette.hero, 0.6))
    topShade.addColorStop(1, withAlpha(palette.hero, 0))
    ctx.fillStyle = topShade
    ctx.fillRect(0, 0, width, 420)
    const bottomShade = ctx.createLinearGradient(0, 640, 0, height)
    bottomShade.addColorStop(0, withAlpha(palette.hero, 0))
    bottomShade.addColorStop(0.45, withAlpha(palette.hero, 0.85))
    bottomShade.addColorStop(1, withAlpha(palette.hero, 0.96))
    ctx.fillStyle = bottomShade
    ctx.fillRect(0, 640, width, height - 640)

    this.brand(pad, pad + 32, 48, palette.onHero, "left")

    const blocks: Block[] = []
    if (text.date) blocks.push(this.dateTile(text.date, pad), gap(56))
    blocks.push(
      this.line(text.activity, `600 44px ${fonts.sans}`, palette.onHeroMuted, pad, maxWidth),
      gap(16),
    )
    blocks.push(...this.title(text.title, 112, 3, pad, maxWidth, "left"), gap(36))
    if (text.place) {
      blocks.push(
        this.line(text.place, `500 48px ${fonts.sans}`, palette.onHero, pad, maxWidth),
        gap(40),
      )
    }
    if (text.occupancy) {
      blocks.push(this.pill(text.occupancy, 48, 96, pad, "left", text.occupancyState === "missing"))
    }
    const urlY = height - 120
    drawStack(blocks, urlY - 96 - stack(blocks))
    this.setFont(`500 40px ${fonts.sans}`, palette.onHeroMuted, "left", "alphabetic")
    ctx.fillText(text.shortUrl, pad, urlY, maxWidth)
  }

  /** 4:5: the map (or the photo) on top with the logo, the band with the title and the stats. */
  private card(text: ShareCardText, { photo, map }: ShareAssets, width: number, height: number) {
    const ctx = this.ctx
    const { palette, fonts } = this
    const pad = 72
    const maxWidth = width - 2 * pad
    const visual = { x: 0, y: 0, w: width, h: 810 }
    ctx.fillStyle = palette.hero
    ctx.fillRect(0, 0, width, height)
    if (map) this.map(map, visual, text.occupancyState === "missing")
    else if (photo) this.cover(photo, visual, 0)
    else this.motif(visual)

    // the logo on a piece of the band, top left (Strava's corner)
    ctx.fillStyle = palette.hero
    ctx.beginPath()
    ctx.roundRect(40, 40, this.brandWidth(44) + 64, 104, 52)
    ctx.fill()
    this.brand(72, 92, 44, palette.onHero, "left")

    const blocks: Block[] = [
      this.line(text.activity, `600 36px ${fonts.sans}`, palette.onHeroMuted, pad, maxWidth),
      gap(12),
      ...this.title(text.title, 80, 2, pad, maxWidth, "left"),
      gap(44),
    ]
    const stats = shareStats(text)
    if (stats.length > 0) {
      const columnWidth = maxWidth / stats.length
      blocks.push({
        height: 30 + 12 + 44,
        draw: (top) => {
          for (const [index, stat] of stats.entries()) {
            const x = pad + index * columnWidth
            const room = columnWidth - 24
            this.setFont(`500 30px ${fonts.sans}`, palette.onHeroMuted, "left", "alphabetic")
            ctx.fillText(stat.label, x, top + 30, room)
            this.setFont(`600 40px ${fonts.sans}`, palette.onHero, "left", "alphabetic")
            const [value = ""] = wrapLines(
              stat.value,
              room,
              (line) => ctx.measureText(line).width,
              1,
            )
            ctx.fillText(value, x, top + 30 + 12 + 40, room)
          }
        },
      })
    }
    drawStack(blocks, visual.h + 64)
    this.setFont(`500 30px ${fonts.sans}`, palette.onHeroMuted, "left", "alphabetic")
    ctx.fillText(text.shortUrl, pad, height - 56, maxWidth)
  }

  private setFont(
    font: string,
    color: string,
    align: CanvasTextAlign,
    baseline: CanvasTextBaseline,
  ) {
    this.ctx.font = font
    this.ctx.fillStyle = color
    this.ctx.textAlign = align
    this.ctx.textBaseline = baseline
  }

  /** One line of text, squeezed rather than cut; its block is as tall as the font's size. */
  private line(
    content: string,
    font: string,
    color: string,
    x: number,
    maxWidth: number,
    align: CanvasTextAlign = "left",
  ): Block {
    const size = Number.parseFloat(/(\d+)px/.exec(font)?.[1] ?? "40")
    return {
      height: size,
      draw: (top) => {
        this.setFont(font, color, align, "alphabetic")
        this.ctx.fillText(content, x, top + size * 0.85, maxWidth)
      },
    }
  }

  /** The title in Bricolage ExtraBold, wrapped by whole words. */
  private title(
    content: string,
    size: number,
    maxLines: number,
    x: number,
    maxWidth: number,
    align: CanvasTextAlign,
  ): Block[] {
    const font = `800 ${size}px ${this.fonts.heading}`
    this.ctx.font = font
    const lines = wrapLines(content, maxWidth, (line) => this.ctx.measureText(line).width, maxLines)
    return lines.map((line) => ({
      height: size * 1.04,
      draw: (top: number) => {
        this.setFont(font, this.palette.onHero, align, "alphabetic")
        this.ctx.fillText(line, x, top + size * 0.86, maxWidth)
      },
    }))
  }

  /** How full, as the status badge: lime while people are missing, else outlined. */
  private pill(
    content: string,
    size: number,
    height: number,
    x: number,
    align: "left" | "center",
    isMissing: boolean,
  ): Block {
    return {
      height,
      draw: (top) => {
        const ctx = this.ctx
        ctx.font = `600 ${size}px ${this.fonts.sans}`
        const width = ctx.measureText(content).width + height
        const left = align === "center" ? x - width / 2 : x
        ctx.beginPath()
        ctx.roundRect(left, top, width, height, height / 2)
        if (isMissing) {
          ctx.fillStyle = this.palette.primary
          ctx.fill()
        } else {
          ctx.strokeStyle = this.palette.onHero
          ctx.lineWidth = 3
          ctx.stroke()
        }
        this.setFont(
          ctx.font,
          isMissing ? this.palette.primaryForeground : this.palette.onHero,
          "left",
          "middle",
        )
        ctx.fillText(content, left + height / 2, top + height / 2 + size * 0.04)
      },
    }
  }

  /** The story's big date tile (DateTile: `secondary` + `tile-border`): „Ne“ / „6. 12.“ / „18:00“. */
  private dateTile(tile: ShareDateTile, x: number): Block {
    const { palette, fonts } = this
    const ctx = this.ctx
    const padX = 44
    const height = 40 + 12 + 120 + 12 + 40 + 2 * 32
    return {
      height,
      draw: (top) => {
        ctx.font = `800 120px ${fonts.heading}`
        const dateWidth = ctx.measureText(tile.date).width
        ctx.font = `600 40px ${fonts.sans}`
        const width = Math.max(dateWidth, ctx.measureText(tile.time).width) + 2 * padX
        ctx.beginPath()
        ctx.roundRect(x, top, width, height, 36)
        ctx.fillStyle = palette.secondary
        ctx.fill()
        ctx.strokeStyle = palette.tileBorder
        ctx.lineWidth = 3
        ctx.stroke()
        const center = x + width / 2
        this.setFont(`600 40px ${fonts.sans}`, palette.secondaryForeground, "center", "alphabetic")
        ctx.fillText(tile.weekday, center, top + 32 + 34)
        this.setFont(
          `800 120px ${fonts.heading}`,
          palette.secondaryForeground,
          "center",
          "alphabetic",
        )
        ctx.fillText(tile.date, center, top + 32 + 52 + 104)
        this.setFont(`600 40px ${fonts.sans}`, palette.secondaryForeground, "center", "alphabetic")
        ctx.fillText(tile.time, center, top + height - 32 - 6)
      },
    }
  }

  /** The photo cropped to cover the box, with the cards' colour grade (DESIGN.md › Event card). */
  private cover(image: HTMLImageElement, box: Box, radius: number) {
    const ctx = this.ctx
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

  /** The map snippet scaled to the box, the pin on the place, OpenStreetMap's credit. */
  private map(snippet: MapSnippet, box: Box, isMissing: boolean) {
    const ctx = this.ctx
    const { palette, fonts } = this
    const scale = box.w / snippet.width
    ctx.save()
    ctx.beginPath()
    ctx.rect(box.x, box.y, box.w, box.h)
    ctx.clip()
    for (const { image, dx, dy } of snippet.tiles) {
      ctx.drawImage(image, box.x + dx * scale, box.y + dy * scale, TILE * scale, TILE * scale)
    }
    ctx.restore()

    // the pin as the map's (Map pin): lime while people are missing, else dark
    const cx = box.x + box.w / 2
    const tipY = box.y + box.h / 2
    const radius = 36
    const headY = tipY - radius * 1.9
    ctx.beginPath()
    ctx.arc(cx, headY, radius, Math.PI * 0.8, Math.PI * 0.2)
    ctx.lineTo(cx, tipY)
    ctx.closePath()
    ctx.fillStyle = isMissing ? palette.primary : palette.hero
    ctx.fill()
    ctx.strokeStyle = isMissing ? palette.hero : palette.onHero
    ctx.lineWidth = 5
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(cx, headY, radius * 0.38, 0, Math.PI * 2)
    ctx.fillStyle = isMissing ? palette.hero : palette.onHero
    ctx.fill()

    // the licence wants the credit on the map
    const credit = "© OpenStreetMap"
    ctx.font = `500 24px ${fonts.sans}`
    const creditWidth = ctx.measureText(credit).width + 24
    ctx.fillStyle = withAlpha(palette.card, 0.85)
    ctx.fillRect(box.x + box.w - creditWidth, box.y + box.h - 40, creditWidth, 40)
    this.setFont(ctx.font, palette.foreground, "right", "middle")
    ctx.fillText(credit, box.x + box.w - 12, box.y + box.h - 20)
  }

  /** Without a photo: the logo's motif, big, in `hero-pattern` with the lime ring (the band's). */
  private motif(box: Box) {
    const size = Math.min(box.w, box.h) * 0.6
    this.mark(
      box.x + (box.w - size) / 2,
      box.y + (box.h - size) / 2,
      size,
      this.palette.heroPattern,
    )
  }

  /** How wide the mark and „HobbyHub“ are at `size`. */
  private brandWidth(size: number): number {
    this.ctx.font = `800 ${size}px ${this.fonts.heading}`
    return size * 1.3 + size * 0.4 + this.ctx.measureText("HobbyHub").width
  }

  /** The mark and „HobbyHub“ on `centerY`, from `x` (left) or around it (center). */
  private brand(x: number, centerY: number, size: number, color: string, align: "left" | "center") {
    const ctx = this.ctx
    const markSize = size * 1.3
    const space = size * 0.4
    const total = this.brandWidth(size)
    const left = align === "center" ? x - total / 2 : x
    this.mark(left, centerY - markSize / 2, markSize, color)
    this.setFont(ctx.font, color, "left", "middle")
    ctx.fillText("HobbyHub", left + markSize + space, centerY)
  }

  /** The logo mark on the band (`LogoMark isOnHero`): dots in `dotColor`, the ring lime. */
  private mark(x: number, y: number, size: number, dotColor: string) {
    const ctx = this.ctx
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
