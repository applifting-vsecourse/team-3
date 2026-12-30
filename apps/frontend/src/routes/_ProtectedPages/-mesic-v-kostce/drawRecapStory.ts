import { LOGO_DOTS, LOGO_GRID, LOGO_ON_HERO } from "@/components/Logo/logoGeometry"

import { loadFonts, readTheme, withAlpha } from "@/features/events/lib/drawShareCard"
import { wrapLines } from "@/features/events/lib/shareCard"
import type { RecapImageText } from "@/features/recap/lib/recapImageText"

export const RECAP_STORY_SIZE = { width: 1080, height: 1920 }

const PAD = 88
const JOIN = "Přidej se na HobbyHub"

type Theme = ReturnType<typeof readTheme>

/**
 * The recap as a 9:16 picture for a story, drawn as the event's share images are: the month's
 * activity in the background, the persona and the numbers in the logo's dots, the lime ring for
 * whoever joins. Null where the browser has no canvas.
 */
export async function drawRecapStory(
  text: RecapImageText,
  photo?: HTMLImageElement,
): Promise<Blob | null> {
  const theme = readTheme()
  const letters = [text.period, text.title, text.line, ...text.stats.map(({ unit }) => unit), JOIN]
  await loadFonts(theme.fonts, `${letters.join(" ")} HobbyHub 0123456789 Ty?`)
  const canvas = document.createElement("canvas")
  canvas.width = RECAP_STORY_SIZE.width
  canvas.height = RECAP_STORY_SIZE.height
  const context = canvas.getContext("2d")
  if (!context) return null
  paintBackground(context, theme, photo)
  paintBrand(context, theme)
  paintCircles(context, theme, text)
  paintText(context, theme, text)
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"))
}

function paintBackground(
  ctx: CanvasRenderingContext2D,
  { palette }: Theme,
  photo?: HTMLImageElement,
) {
  const { width, height } = RECAP_STORY_SIZE
  ctx.fillStyle = palette.hero
  ctx.fillRect(0, 0, width, height)
  if (!photo) return
  const ratio = Math.max(width / photo.naturalWidth, height / photo.naturalHeight)
  const [w, h] = [photo.naturalWidth * ratio, photo.naturalHeight * ratio]
  ctx.drawImage(photo, (width - w) / 2, (height - h) / 2, w, h)
  const shade = ctx.createLinearGradient(0, 0, 0, height)
  shade.addColorStop(0, withAlpha(palette.hero, 0.65))
  shade.addColorStop(0.6, withAlpha(palette.hero, 0.9))
  shade.addColorStop(1, palette.hero)
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, width, height)
}

function paintBrand(ctx: CanvasRenderingContext2D, { palette, fonts }: Theme) {
  const size = 64
  const unit = size / LOGO_GRID
  const dot = (cx: number, cy: number, radius: number) => {
    ctx.beginPath()
    ctx.arc(PAD + cx * unit, PAD + cy * unit, radius * unit, 0, Math.PI * 2)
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
  ctx.fillStyle = palette.onHero
  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  ctx.font = `800 48px ${fonts.heading}`
  ctx.fillText("HobbyHub", PAD + size + 20, PAD + size / 2)
}

/** The numbers in the three dots, „Ty?“ in the ring. */
function paintCircles(
  ctx: CanvasRenderingContext2D,
  { palette, fonts }: Theme,
  { stats }: RecapImageText,
) {
  const size = 380
  const gap = 24
  const left = (RECAP_STORY_SIZE.width - 2 * size - gap) / 2
  const top = 290
  const centerOf = (index: number) => ({
    x: left + size / 2 + (index % 2) * (size + gap),
    y: top + size / 2 + Math.floor(index / 2) * (size + gap),
  })
  ctx.textAlign = "center"
  ctx.textBaseline = "alphabetic"
  for (const index of [0, 1, 2]) {
    const { x, y } = centerOf(index)
    const stat = stats[index]
    ctx.beginPath()
    ctx.arc(x, y, size / 2, 0, Math.PI * 2)
    ctx.fillStyle = stat ? palette.onHero : palette.heroPattern
    ctx.fill()
    if (!stat) continue
    ctx.fillStyle = palette.hero
    ctx.font = `800 170px ${fonts.heading}`
    ctx.fillText(String(stat.value), x, y + 40, size - 60)
    ctx.font = `600 46px ${fonts.sans}`
    ctx.fillText(stat.unit, x, y + 110, size - 60)
  }
  const { x, y } = centerOf(3)
  ctx.beginPath()
  ctx.arc(x, y, size / 2 - 8, 0, Math.PI * 2)
  ctx.strokeStyle = palette.primary
  ctx.lineWidth = 16
  ctx.stroke()
  ctx.fillStyle = palette.onHero
  ctx.font = `800 120px ${fonts.heading}`
  ctx.fillText("Ty?", x, y + 42)
}

function paintText(
  ctx: CanvasRenderingContext2D,
  { palette, fonts }: Theme,
  { period, title, line }: RecapImageText,
) {
  const { width, height } = RECAP_STORY_SIZE
  const maxWidth = width - 2 * PAD
  let y = 1240
  const measure = (part: string) => ctx.measureText(part).width
  const write = (content: string, font: string, color: string, leading: number, rows: number) => {
    ctx.font = font
    ctx.fillStyle = color
    for (const row of wrapLines(content, maxWidth, measure, rows)) {
      ctx.fillText(row, PAD, y, maxWidth)
      y += leading
    }
  }
  ctx.textAlign = "left"
  ctx.textBaseline = "alphabetic"
  write(period, `600 44px ${fonts.sans}`, palette.onHeroMuted, 124, 1)
  write(title, `800 120px ${fonts.heading}`, palette.onHero, 122, 2)
  write(line, `500 48px ${fonts.sans}`, palette.onHero, 62, 2)

  y = height - 120
  ctx.font = `700 48px ${fonts.sans}`
  const pill = ctx.measureText(JOIN).width + 96
  ctx.beginPath()
  ctx.roundRect(PAD, y - 68, pill, 104, 52)
  ctx.fillStyle = palette.primary
  ctx.fill()
  ctx.fillStyle = palette.primaryForeground
  ctx.fillText(JOIN, PAD + 48, y)
}
