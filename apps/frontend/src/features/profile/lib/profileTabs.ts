import { z } from "zod"

/**
 * The tab of Můj profil in the URL (N46): `?zalozka=pratele` or `?zalozka=hodnoceni`; without one
 * O mně. In the URL, so the back button and a shared link return to the same tab.
 */
export const profileSearchSchema = z.object({
  zalozka: z.enum(["pratele", "hodnoceni"]).optional().catch(undefined),
})
export type ProfileTab = "o-mne" | "pratele" | "hodnoceni"
