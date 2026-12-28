import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { HistoryEntry, ReportQuote } from "@/features/admin/api/directoryApi"

import { InterventionHistory } from "./InterventionHistory"
import { ReportQuotes } from "./ReportQuotes"

const quote = (note: string): ReportQuote => ({
  reason: "spam",
  note,
  createdAt: new Date("2026-12-01T10:00:00.000Z"),
  reporter: { id: note, name: "Pavla Veselá" },
})

describe("ReportQuotes", () => {
  it("shows two quotes and the rest behind „Zobrazit další“ (Figma S-02d)", async () => {
    render(<ReportQuotes reports={[quote("První"), quote("Druhé"), quote("Třetí")]} />)

    expect(screen.getAllByRole("listitem")).toHaveLength(2)
    expect(screen.queryByText("„Třetí“")).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Zobrazit další 1" }))

    expect(screen.getAllByRole("listitem")).toHaveLength(3)
    expect(screen.getByText("„Třetí“")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Zobrazit další/ })).not.toBeInTheDocument()
  })

  it("shows two or fewer without the button", () => {
    render(<ReportQuotes reports={[quote("První"), quote("Druhé")]} />)

    expect(screen.getAllByRole("listitem")).toHaveLength(2)
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })
})

describe("InterventionHistory", () => {
  it("a dismissal without a reason shows no empty quote (#71)", () => {
    const dismissal: HistoryEntry = {
      id: "a1",
      type: "dismiss_reports",
      targetType: "user",
      targetId: "u1",
      targetLabel: "Jana Malá",
      reason: "",
      at: new Date("2026-12-03T15:40:00.000Z"),
      by: { id: "admin", name: "Hana Kovářová" },
      revertedAt: null,
    }
    render(
      <InterventionHistory
        history={[dismissal]}
        hasTarget={false}
        empty="Žádné"
      />,
    )

    expect(screen.getByText("Zamítnutí nahlášení")).toBeInTheDocument()
    expect(screen.queryByText("„“")).not.toBeInTheDocument()
  })
})
