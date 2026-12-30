import { PublicProfileState } from "./PublicProfileState"

export function PublicProfileLoading() {
  return (
    <PublicProfileState title="Profil uživatele">
      <p
        role="status"
        aria-busy="true"
        className="text-muted-foreground"
      >
        Načítání profilu…
      </p>
    </PublicProfileState>
  )
}
