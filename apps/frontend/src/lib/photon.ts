/**
 * Photon: a search over OpenStreetMap data, public, no key, CORS `*` (https://photon.komoot.io).
 * The address field and Lokalita both only use it to fill in quicker: when it is slow or down,
 * they work without it.
 */
export const PHOTON_URL = "https://photon.komoot.io/api/"

/** Czechia and a little around it, `minLon,minLat,maxLon,maxLat`: callers drop foreign hits. */
export const CZECHIA_BBOX = "12.09,48.55,18.86,51.06"

const TIMEOUT_MS = 5000

/** Photon's answer; gives up on a slow one, and on one nobody waits for any more. */
export const searchPhoton = async (url: string | URL, signal: AbortSignal): Promise<unknown> => {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS)
  const abort = () => controller.abort()
  signal.addEventListener("abort", abort)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) throw new Error(`Photon ${response.status}`)
    return await response.json()
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener("abort", abort)
  }
}
