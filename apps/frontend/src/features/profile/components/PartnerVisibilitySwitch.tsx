import { useId } from "react"

import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"

import type { SelfProfile } from "@/features/profile/api/profileSchemas"
import { useSavePartnerVisibility } from "@/features/profile/hooks/useProfileMutations"

/** What others see, in one sentence; the same words as the onboarding's switch. */
export const PARTNER_VISIBILITY_HINT =
  "Lidé z okolí, které baví to co tebe, uvidí tvoje jméno, profilovou fotku (pokud ji ukazuješ všem), zájmy, přibližnou vzdálenost a počet společných akcí, nikdy přesné místo."

/**
 * „Ukazovat mě v Najdi parťáka“ on /profil/upravit (PO 29. 11.): on by default, off here. Where
 * Bumble's Snooze and Hinge's Pause sit — a labelled switch in the profile's settings — and as
 * with them, who is hidden doesn't see anyone either, so the second line says so.
 *
 * A switch acts at once (it is not part of „Uložit změny“). While it saves it shows the new
 * state and ignores further presses, so two quick presses never race; a failure puts the saved
 * state back and says so.
 */
export function PartnerVisibilitySwitch({
  profile,
  onSaved,
}: {
  profile: SelfProfile
  onSaved?: () => Promise<void>
}) {
  const switchId = useId()
  const hintId = useId()
  const save = useSavePartnerVisibility(profile.id, onSaved)
  const isOn = (save.isPending ? save.variables : undefined) ?? profile.partnerDiscoverable
  return (
    <div className="flex flex-col gap-3 border-t border-card-border pt-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Label
            htmlFor={switchId}
            className="text-body leading-snug font-semibold"
          >
            Ukazovat mě v Najdi parťáka
          </Label>
          <p
            id={hintId}
            className="text-sm text-muted-foreground"
          >
            {PARTNER_VISIBILITY_HINT} Když to vypneš, neuvidíš tam nikoho ani ty.
          </p>
        </div>
        <Switch
          id={switchId}
          checked={isOn}
          aria-describedby={hintId}
          aria-busy={save.isPending}
          onCheckedChange={(isOn) => {
            if (!save.isPending) save.mutate(isOn)
          }}
          className="mt-1"
        />
      </div>
      {save.isError ? (
        <p
          role="alert"
          className="text-sm text-destructive"
        >
          {save.error.message || "Nastavení se nepodařilo uložit. Zkus to znovu."}
        </p>
      ) : null}
      {save.isSuccess ? (
        <p
          role="status"
          className="text-sm"
        >
          {profile.partnerDiscoverable
            ? "Zapnuto. Lidé z okolí tě v Najdi parťáka uvidí."
            : "Vypnuto. V Najdi parťáka tě nikdo neuvidí."}
        </p>
      ) : null}
    </div>
  )
}
