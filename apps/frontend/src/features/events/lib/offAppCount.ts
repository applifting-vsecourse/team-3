import { placesLeftLabel } from "@/lib/occupancy"

/** The places the people off the app may take next to the approved (#556); null without a maximum. */
export const offAppRoom = (maxParticipants: string, approvedCount: number): number | null =>
  maxParticipants.trim() === "" || !/^\d+$/.test(maxParticipants.trim())
    ? null
    : Math.max(0, Number(maxParticipants) - approvedCount)

/**
 * The form's hint under „Lidé mimo aplikaci“ (#556): how many places stay for sign-ups in the
 * app, „Pro přihlášky z aplikace zbývají 3 místa.“; null without a maximum, or while the numbers
 * don't fit – the field's error says that.
 */
export function offAppPlacesLeftHint(
  maxParticipants: string,
  offAppCount: string,
  approvedCount: number,
): string | null {
  const room = offAppRoom(maxParticipants, approvedCount)
  const offApp = offAppCount.trim() === "" ? 0 : Number(offAppCount)
  if (room === null || !Number.isInteger(offApp) || offApp < 0 || offApp > room) return null
  return `Pro přihlášky z aplikace ${placesLeftLabel(room - offApp).toLocaleLowerCase("cs")}.`
}
