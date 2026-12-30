import { Button } from "@/components/ui/button"

import { PublicProfileState } from "./PublicProfileState"

export function PublicProfileError({ onRetry }: { onRetry: () => void }) {
  return (
    <PublicProfileState title="Profil uživatele">
      <p
        role="alert"
        className="text-destructive"
      >
        Profil se nepodařilo načíst. Zkontroluj připojení a zkus to znovu.
      </p>
      <Button
        variant="outline"
        onClick={onRetry}
      >
        Zkusit znovu
      </Button>
    </PublicProfileState>
  )
}
