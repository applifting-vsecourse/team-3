import { EyeOff } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

import type { EventDetail } from "@/features/events/api/eventSchemas"

// what nobody but the superadmin sees: the event is out of every list (#308)
// a state, not an error: info tone (review #380), with the reason it was deactivated
export function HiddenEventNotice({ event }: { event: EventDetail }) {
  return (
    <Alert variant="info">
      <EyeOff />
      <AlertTitle>Akce je deaktivovaná</AlertTitle>
      <AlertDescription className="flex flex-col gap-1">
        {event.hiddenReason ? (
          <p className="whitespace-pre-line">Důvod: {event.hiddenReason}</p>
        ) : null}
        <p>
          Zmizela z výpisu, mapy, úvodní stránky i z Moje akce. Vidíš ji jen ty jako správce
          HobbyHubu, ostatním se na odkazu ukáže, že akce není dostupná.
        </p>
        {event.hiddenWithGroup ? (
          <p>
            Deaktivovaná je i její skupina, takže akci teď obnovit nejde. Skupinu obnovíš v historii
            zásahů.
          </p>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}
