import { Info } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

/**
 * The group page for someone its admins blocked (#63, Figma A-08 · Stavy tlačítka skupiny ›
 * Zablokovaný): in place of the group's events, which they don't get, one line on why — the
 * upozornění about the block leads here. „Správa skupiny“: the app doesn't know the admin's
 * gender.
 */
export function BlockedGroupNotice() {
  return (
    <Alert variant="neutral">
      <Info aria-hidden />
      <AlertTitle>Akce skupiny nevidíš</AlertTitle>
      <AlertDescription>
        Správa skupiny tě zablokovala. Do skupiny se nemůžeš přidat ani požádat o členství.
      </AlertDescription>
    </Alert>
  )
}
