import { peopleLabel } from "@/lib/occupancy"

import { countLabel } from "@/features/admin/lib/directory"

/** The same kinds and order as the API's BLOCK_REASON_KINDS (Figma S-02b „Důvod *“). */
export const BLOCK_REASON_KINDS = [
  { value: "spam", label: "Spam nebo podvod" },
  { value: "dangerous", label: "Nebezpečné chování" },
  { value: "repeated", label: "Opakované porušení" },
  { value: "other", label: "Jiné" },
] as const

export type BlockReasonKind = (typeof BLOCK_REASON_KINDS)[number]["value"]

/** What happens to the upcoming events the user organizes. */
export type UpcomingChoice = "cancel" | "deactivate"

export type BlockRequest = {
  reason: string
  reasonKind: BlockReasonKind
  upcoming: UpcomingChoice
}

export type BlockPreview = {
  name: string
  upcomingEvents: number
  signedUp: number
  groups: { id: string; name: string; members: number }[]
  openReports: number
}

const joinCzech = (parts: string[]): string =>
  parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} a ${parts.at(-1)}`

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * „Co se stane“ (Figma S-02b): one line each, the ones that don't apply left out. The block
 * resolves the reports on the profile and on the upcoming events it cancels or deactivates; those
 * on groups and ratings stay for the superadmin to decide (#71).
 */
export function blockConsequences(preview: BlockPreview): string[] {
  const lines = [`${preview.name} se odhlásí všude a znovu se nepřihlásí, profil zmizí.`]
  if (preview.openReports > 0) {
    lines.push(
      `${countLabel(preview.openReports, [
        "otevřené nahlášení",
        "otevřená nahlášení",
        "otevřených nahlášení",
      ])} ${preview.upcomingEvents > 0 ? "na profil a na nadcházející akce" : "na profil"} se vyřídí.`,
    )
  }
  const runs: string[] = []
  if (preview.upcomingEvents > 0) {
    const events = countLabel(preview.upcomingEvents, [
      "nadcházející akci",
      "nadcházející akce",
      "nadcházejících akcí",
    ])
    runs.push(
      preview.signedUp > 0
        ? `pořádá ${events} (přihlášených: ${preview.signedUp})`
        : `pořádá ${events}`,
    )
  }
  if (preview.groups.length > 0) {
    const groups = preview.groups.map((group) => `${group.name} (členů: ${group.members})`)
    runs.push(
      `spravuje ${preview.groups.length === 1 ? "skupinu" : "skupiny"} ${joinCzech(groups)}`,
    )
  }
  if (runs.length > 0) lines.push(`${capitalize(runs.join(" a "))}.`)
  return lines
}

/** „Zrušit – …“: who gets the e-mail, when anyone does; lower case after the dash. */
export function cancelHint(signedUp: number): string {
  return signedUp > 0
    ? `e-mail o zrušení dostanou všichni přihlášení (${peopleLabel(signedUp)}). Zrušení se s odblokováním nevrátí.`
    : "zrušení se s odblokováním nevrátí."
}
