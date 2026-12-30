import { useId } from "react"
import { useQuery } from "@tanstack/react-query"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { isPremiumEnabled } from "@/config/env"

import { emailPreferencesQueryOptions } from "@/features/notifications/api/notificationsQueryOptions"
import type { EmailGroup } from "@/features/notifications/api/notificationsSchemas"
import { useSaveEmailPreference } from "@/features/notifications/hooks/useNotificationMutations"

/** Each switch's name, here and on the unsubscribe page (QA-A059). */
export const EMAIL_GROUP_LABELS: Record<EmailGroup, string> = {
  emailReminders: "Připomínky akcí",
  emailEventUpdates: "Změny a zrušení akcí, na které jdu",
  emailRequests: "Žádosti a přátelé",
  emailMessages: "Zprávy organizátorů a oznámení skupin",
  emailRecommendations: "Promované akce v okolí",
  emailRecap: "Měsíc v kostce",
}

/** The switches in the order the API's groups are documented (PO-13). */
const GROUPS: { group: EmailGroup; label: string }[] = (
  ["emailReminders", "emailEventUpdates", "emailRequests", "emailMessages", "emailRecap"] as const
).map((group) => ({ group, label: EMAIL_GROUP_LABELS[group] }))

/** Promoted events (#104) exist only with the paid plan on; so does their switch. */
const RECOMMENDATIONS: { group: EmailGroup; label: string } = {
  group: "emailRecommendations",
  label: `${EMAIL_GROUP_LABELS.emailRecommendations} (nejvýš jednou týdně)`,
}

/**
 * E-maily on /profil/nastaveni (PO-13): one switch per group, all on by default. Each saves on
 * its own; the upozornění in the app stay whatever is switched off. Verification and password
 * e-mails are not here, they always go.
 */
export function EmailPreferences({
  viewerId,
  isRecommendationsShown = isPremiumEnabled,
}: {
  viewerId: string
  /** For tests; the app reads VITE_PREMIUM_ENABLED. */
  isRecommendationsShown?: boolean
}) {
  const groups = isRecommendationsShown ? [...GROUPS, RECOMMENDATIONS] : GROUPS
  const headingId = useId()
  const query = useQuery(emailPreferencesQueryOptions(viewerId))
  const save = useSaveEmailPreference(viewerId)
  return (
    <section
      className="space-y-4"
      aria-labelledby={headingId}
    >
      <h3
        id={headingId}
        className="text-body font-semibold"
      >
        E-maily
      </h3>
      <p className="text-sm text-muted-foreground">
        Co ti máme posílat e-mailem. Upozornění v aplikaci dostaneš vždy.
      </p>
      {query.error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3"
        >
          <p className="text-sm text-destructive">
            Nastavení e-mailů se nepodařilo načíst. Zkontroluj připojení a zkus to znovu.
          </p>
          <Button
            variant="outline"
            onClick={() => void query.refetch()}
          >
            Zkusit znovu
          </Button>
        </div>
      ) : !query.data ? (
        <p
          role="status"
          className="text-sm text-muted-foreground"
        >
          Načítám nastavení e-mailů…
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {groups.map(({ group, label }) => (
            <li key={group}>
              <PreferenceRow
                label={label}
                isChecked={query.data[group]}
                onChange={(isOn) => save.mutate({ group, isOn })}
              />
            </li>
          ))}
        </ul>
      )}
      {save.isError ? (
        <p
          role="alert"
          className="text-sm text-destructive"
        >
          Změnu se nepodařilo uložit. Zkus to znovu.
        </p>
      ) : null}
    </section>
  )
}

function PreferenceRow({
  label,
  isChecked,
  onChange,
}: {
  label: string
  isChecked: boolean
  onChange: (isOn: boolean) => void
}) {
  const id = useId()
  return (
    // the whole row is the target, 40 px high on a phone too (DESIGN.md › Accessibility): the
    // label reaches the switch (padding, no gap), and the kit's 44 × 24 px switch stretches its
    // own target to 40 px with a transparent ::after
    <div className="flex min-h-10 items-center justify-between">
      <Label
        htmlFor={id}
        className="flex-1 py-2 pr-4 text-body leading-snug font-normal"
      >
        {label}
      </Label>
      <Switch
        id={id}
        checked={isChecked}
        onCheckedChange={onChange}
      />
    </div>
  )
}
