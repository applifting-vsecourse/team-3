import ball from "./icons/ball.svg?raw"
import dice from "./icons/dice.svg?raw"
import message from "./icons/message.svg?raw"
import mountain from "./icons/mountain.svg?raw"
import music from "./icons/music.svg?raw"
import racket from "./icons/racket.svg?raw"
import route from "./icons/route.svg?raw"
import users from "./icons/users.svg?raw"

// The same drawings as `CategoryIcon`, as text — for a canvas (the share images), which can't
// draw a React component.
const SOURCES: Record<string, string> = {
  ball,
  dice,
  message,
  mountain,
  music,
  racket,
  route,
  users,
}

/**
 * The category's icon as an SVG data URL in `color` (the drawings stroke in `currentColor`),
 * `size` px big so a canvas draws it sharp; undefined for an unknown icon.
 */
export function categoryIconDataUrl(icon: string, color: string, size: number): string | undefined {
  const source = SOURCES[icon]
  if (!source) return undefined
  const svg = source
    .replaceAll("currentColor", color)
    .replace(/width="\d+"/, `width="${size}"`)
    .replace(/height="\d+"/, `height="${size}"`)
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
