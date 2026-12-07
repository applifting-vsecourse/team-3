import { toast } from "sonner"

/**
 * The dialog of a dismissal (Figma S-01zd, review #698): it asks first, and the reason is optional;
 * written, the reports keep it (#596).
 */
export const DISMISS_DIALOG = {
  description:
    "Nahlášení se uzavřou bez zásahu. Kdo nahlásil, nic se nedozví a může nahlásit znovu.",
  label: "Důvod (nepovinné)",
  placeholder: "Bez konkrétního porušení pravidel.",
  hint: "Zůstane jen v historii zásahů.",
} as const

/**
 * A dismissal's answer: how many it closed, or that someone else decided first (review #698:
 * the server says `dismissed: 0` when nothing was open any more).
 */
export const dismissedToast = (dismissed: number, done: string) =>
  dismissed === 0
    ? toast.info("Tohle nahlášení už mezitím vyřídil jiný správce.")
    : toast.success(done)
