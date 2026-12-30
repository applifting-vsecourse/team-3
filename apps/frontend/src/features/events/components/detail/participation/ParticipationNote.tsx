export function ParticipationNote({ children }: { children: string }) {
  return (
    <p
      data-slot="participation-note"
      className="text-sm text-muted-foreground"
    >
      {children}
    </p>
  )
}
