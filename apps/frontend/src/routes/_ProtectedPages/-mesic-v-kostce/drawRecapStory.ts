import { LOGO_DOTS, LOGO_GRID, LOGO_ON_HERO } from "@/components/Logo/logoGeometry"

import { loadFonts, readTheme, withAlpha } from "@/features/events/lib/drawShareCard"
import { wrapLines } from "@/features/events/lib/shareCard"
import type { RecapImageText } from "@/features/recap/lib/recapImageText"

export const RECAP_STORY_SIZE = { width: 1080, height: 1920 }

const PAD = 88
const JOIN = "Přidej se na HobbyHub"
/** Between the app's own bars: Instagram lays its name on top and the reply field at the bottom. */
const SAFE = { top: 250, bottom: 1580 }
/** Where the photo has faded into the band's green, so the text never lies on it. */
const PHOTO_END = 1080
const BRAND_SIZE = 72

type Theme = ReturnType<typeof readTheme>

/**
 * The recap as a 9:16 picture for a story, drawn as the event's share images are: a photo of the
 * main activity on top, the persona large under it, the numbers and the way to HobbyHub. A month
 * without an event has the logo there. Null where the browser has no canvas.
 */
export async function drawRecapStory(
  text: RecapImageText,
  photo?: HTMLImageElement,
): Promise<Blob | null> {
  const theme = readTheme()
  const letters = [text.period, text.title, text.line, ...text.stats.map(({ unit }) => unit), JOIN]
  await loadFonts(theme.fonts, `${letters.join(" ")} HobbyHub 0123456789`)
  const canvas = document.createElement("canvas")
  canvas.width = RECAP_STORY_SIZE.width
  canvas.height = RECAP_STORY_SIZE.height
  const context = canvas.getContext("2d")
  if (!context) return null
  context.fillStyle = theme.palette.hero
  context.fillRect(0, 0, canvas.width, canvas.height)
  if (photo) paintPhoto(context, theme, photo)
  paintBrand(context, theme)
  const textTop = paintText(context, theme, text)
  if (!photo) {
    // in the middle of what a one-row or a two-row title leaves under the brand
    const top = SAFE.top + BRAND_SIZE
    const size = Math.min(460, textTop - top - 2 * 48)
    paintLogo(context, theme, {
      left: (canvas.width - size) / 2,
      top: (top + textTop - size) / 2,
      size,
    })
  }
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"))
}

function paintPhoto(ctx: CanvasRenderingContext2D, { palette }: Theme, photo: HTMLImageElement) {
  const { width } = RECAP_STORY_SIZE
  const ratio = Math.max(width / photo.naturalWidth, PHOTO_END / photo.naturalHeight)
  const [w, h] = [photo.naturalWidth * ratio, photo.naturalHeight * ratio]
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, width, PHOTO_END)
  ctx.clip()
  ctx.drawImage(photo, (width - w) / 2, (PHOTO_END - h) / 2, w, h)
  ctx.restore()
  const shade = ctx.createLinearGradient(0, 0, 0, PHOTO_END)
  shade.addColorStop(0, withAlpha(palette.hero, 0.85))
  shade.addColorStop(0.32, withAlpha(palette.hero, 0.7))
  shade.addColorStop(0.45, withAlpha(palette.hero, 0))
  shade.addColorStop(0.55, withAlpha(palette.hero, 0))
  shade.addColorStop(0.82, palette.hero)
  shade.addColorStop(1, palette.hero)
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, width, PHOTO_END + 1)
}

function paintLogo(
  ctx: CanvasRenderingContext2D,
  { palette }: Theme,
  { left, top, size }: { left: number; top: number; size: number },
) {
  const unit = size / LOGO_GRID
  const dot = (cx: number, cy: number, radius: number) => {
    ctx.beginPath()
    ctx.arc(left + cx * unit, top + cy * unit, radius * unit, 0, Math.PI * 2)
  }
  ctx.fillStyle = palette.onHero
  for (const [cx, cy] of LOGO_DOTS) {
    dot(cx, cy, LOGO_ON_HERO.dotRadius)
    ctx.fill()
  }
  const { ring } = LOGO_ON_HERO
  dot(ring.cx, ring.cy, ring.r)
  ctx.strokeStyle = palette.primary
  ctx.lineWidth = ring.strokeWidth * unit
  ctx.stroke()
}

function paintBrand(ctx: CanvasRenderingContext2D, theme: Theme) {
  const size = BRAND_SIZE
  paintLogo(ctx, theme, { left: PAD, top: SAFE.top, size })
  ctx.fillStyle = theme.palette.onHero
  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  ctx.font = `800 54px ${theme.fonts.heading}`
  ctx.fillText("HobbyHub", PAD + size + 20, SAFE.top + size / 2)
}

/** From the bottom of the safe part up, so a short title leaves the room to the photo; returns its top. */
function paintText(
  ctx: CanvasRenderingContext2D,
  { palette, fonts }: Theme,
  { period, title, line, stats }: RecapImageText,
): number {
  const maxWidth = RECAP_STORY_SIZE.width - 2 * PAD
  ctx.textAlign = "left"
  ctx.textBaseline = "alphabetic"
  const measure = (part: string) => ctx.measureText(part).width
  const pill = (content: string, top: number, font: string) => {
    ctx.font = font
    const height = 92
    ctx.beginPath()
    ctx.roundRect(PAD, top, measure(content) + 80, height, height / 2)
    ctx.fillStyle = palette.primary
    ctx.fill()
    ctx.fillStyle = palette.primaryForeground
    ctx.fillText(content, PAD + 40, top + 62)
  }
  /** `bottom` is the last row's baseline; returns the first row's. */
  const writeUp = (content: string, bottom: number, font: string, leading: number) => {
    ctx.font = font
    ctx.fillStyle = palette.onHero
    const rows = wrapLines(content, maxWidth, measure, 2)
    const first = bottom - (rows.length - 1) * leading
    rows.forEach((row, index) => ctx.fillText(row, PAD, first + index * leading, maxWidth))
    return first
  }

  let y = SAFE.bottom - 92
  pill(JOIN, y, `700 44px ${fonts.sans}`)
  y -= 64
  if (stats.length > 0) {
    const column = maxWidth / stats.length
    stats.forEach(({ value, unit }, index) => {
      const x = PAD + index * column
      ctx.fillStyle = palette.onHero
      ctx.font = `600 42px ${fonts.sans}`
      ctx.fillText(unit, x, y, column - 24)
      ctx.font = `800 132px ${fonts.heading}`
      ctx.fillText(String(value), x, y - 58, column - 24)
    })
    y -= 218
  }
  y = writeUp(line, y, `500 46px ${fonts.sans}`, 60) - 84
  y = writeUp(title, y, `800 132px ${fonts.heading}`, 128) - 132 - 92
  pill(period, y, `700 42px ${fonts.sans}`)
  return y
}
