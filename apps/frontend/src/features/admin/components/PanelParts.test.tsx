import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { ReportQuote } from "@/features/admin/api/directoryApi"
import { ReportQuotes } from "@/features/admin/components/PanelParts"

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
