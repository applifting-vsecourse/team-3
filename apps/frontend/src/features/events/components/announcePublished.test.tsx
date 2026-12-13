import { act, render, screen } from "@testing-library/react"
import { Toaster } from "sonner"
import { describe, expect, it } from "vitest"

import { announcePublished } from "@/features/events/components/announcePublished"

describe("announcePublished (#188, N26)", () => {
  // N26: „Akce je venku“ is the detail's dialog now, no toast for a successful publish
  it("a published event: no toast, the detail's dialog says it", async () => {
    render(<Toaster />)

    act(() => announcePublished())

    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByText(/zveřejněná/)).not.toBeInTheDocument()
  })

  it("an image that didn't upload: a toast says why and where to add it", async () => {
    render(<Toaster />)

    act(() => announcePublished("Soubor je moc velký."))

    expect(
      await screen.findByText(
        "Obrázek se nenahrál. Soubor je moc velký. Přidat ho můžeš v úpravě akce.",
      ),
    ).toBeInTheDocument()
  })
})
