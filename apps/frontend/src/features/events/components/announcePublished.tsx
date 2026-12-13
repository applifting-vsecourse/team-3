import { toast } from "sonner"

/**
 * After „Zveřejnit“ the page opens the new event's detail (Figma D-01) with „Akce je venku“
 * (N26, `?zverejneno=1`, the detail's dialog) in place of the toast that used to say it; the
 * detail says where it is now for its organizer too (MyEventsNote, #188).
 *
 * `imageError`: the event is published but its image (#77) didn't upload — a toast says why and
 * where to add it.
 */
export function announcePublished(imageError?: string | null): void {
  if (imageError) {
    toast.error(`Obrázek se nenahrál. ${imageError} Přidat ho můžeš v úpravě akce.`, {
      duration: 10_000,
    })
  }
}
