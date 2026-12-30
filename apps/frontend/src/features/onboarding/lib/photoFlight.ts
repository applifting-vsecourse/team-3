import { activityPhoto } from "@/assets/activity-photos"

export type PhotoFlight = {
  id: string
  src: string
  left: number
  top: number
  x: number
  y: number
}

export function photoFlight(
  id: string,
  slug: string,
  card: HTMLElement,
  slot: HTMLElement | null,
): PhotoFlight | undefined {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !slot) return undefined
  const photo = activityPhoto(slug)
  if (!photo) return undefined

  const from = card.getBoundingClientRect()
  const to = slot.getBoundingClientRect()
  if (!from.width || !to.width || to.top >= window.innerHeight) return undefined
  const x = from.left + from.width / 2
  const y = from.top + from.height / 2
  return {
    id,
    src: photo.src,
    left: x - 32,
    top: y - 32,
    x: to.left + to.width / 2 - x,
    y: to.top + to.height / 2 - y,
  }
}
