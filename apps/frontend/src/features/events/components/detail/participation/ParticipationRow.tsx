import { type ReactNode } from "react"

// Stacked, the buttons take the width of the bar or the panel (Figma A-05, A-05d).
// The desktop panel lays the column into its own and puts the notes after „Sdílet odkaz“.
export function ParticipationRow({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="participation"
      className="flex flex-col gap-3"
    >
      {children}
    </div>
  )
}
