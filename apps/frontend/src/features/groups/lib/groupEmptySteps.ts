import type { GroupType } from "@/features/groups/api/groupSchemas"

/** What comes next while the admin is alone and nobody asks (#371). */
export function groupEmptySteps(type: GroupType): string[] {
  return [
    "Pošli odkaz na skupinu – v chatu party nebo na sítích.",
    type === "closed"
      ? "Neveřejná skupina: každá žádost o členství se objeví tady a schválíš ji."
      : "Kdo se ke skupině přidá, objeví se tady.",
    "Až budou ve skupině další, „Napsat členům“ jim pošle zprávu všem najednou.",
  ]
}
