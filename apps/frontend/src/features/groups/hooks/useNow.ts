import { useEffect, useState } from "react"

/** How often an open list refreshes, so a link that expires leaves it and countdowns move. */
export const INVITE_REFRESH_MS = 30_000

/** The current time, moving every 30 s while `isActive`: countdowns and expired links. */
export function useNow(isActive: boolean): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    if (!isActive) return
    const timer = setInterval(() => setNow(new Date()), INVITE_REFRESH_MS)
    return () => clearInterval(timer)
  }, [isActive])
  return now
}
