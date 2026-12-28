import { ROUTES } from "@/app/routes"

// a shared link has no history: back to the events, as before
export const PROFILE_BACK = { to: ROUTES.events, fallbackLabel: "Všechny akce" } as const
