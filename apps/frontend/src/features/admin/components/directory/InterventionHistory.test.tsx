import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { HistoryEntry } from "@/features/admin/api/directoryApi"

import { InterventionHistory } from "./InterventionHistory"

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
