import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { OnboardingDecision } from "./OnboardingDecision"

describe("OnboardingDecision", () => {
  // review #384: DialogTitle's kit classes (text-lg, font-semibold) shrank it to 18 px SemiBold
  it("shows the heading in the Title style, not the kit's dialog size", () => {
    render(
      <OnboardingDecision
        interests={[{ id: "volleyball", slug: "volejbal", name: "Volejbal", keywords: [] }]}
        locality={{
          id: "p13",
          slug: "praha-13",
          name: "Praha 13",
          parentId: "p",
          lat: 50,
          lng: 14,
        }}
        isSaving={false}
        onSave={vi.fn()}
        onProfile={vi.fn()}
        onClose={vi.fn()}
        onRestoreFocus={vi.fn()}
      />,
    )

    const heading = screen.getByRole("heading", { name: "Máš vybráno!" })
    expect(heading).toHaveClass("type-title")
    expect(heading).not.toHaveClass("text-lg")
    expect(heading).not.toHaveClass("font-semibold")
    expect(heading).not.toHaveClass("leading-none")
  })

  // #64: besides saving, the confirmation offers the optional „Představ se partě“ step
  it("offers the optional profile step next to saving", async () => {
    const onProfile = vi.fn()
    const onSave = vi.fn()
    render(
      <OnboardingDecision
        interests={[{ id: "volleyball", slug: "volejbal", name: "Volejbal", keywords: [] }]}
        locality={{ id: "p", slug: "praha", name: "Praha", parentId: null, lat: 50, lng: 14 }}
        isSaving={false}
        onSave={onSave}
        onProfile={onProfile}
        onClose={vi.fn()}
        onRestoreFocus={vi.fn()}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: "Povědět něco o sobě" }))
    expect(onProfile).toHaveBeenCalledOnce()
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Uložit a ukázat akce" })).toBeInTheDocument()
  })

  it("offers Najdi parťáka as a second way out, which saves the same choice (#84)", async () => {
    const onSave = vi.fn()
    const onSaveForPartners = vi.fn()
    render(
      <OnboardingDecision
        interests={[{ id: "volleyball", slug: "volejbal", name: "Volejbal", keywords: [] }]}
        locality={{
          id: "p13",
          slug: "praha-13",
          name: "Praha 13",
          parentId: "p",
          lat: 50,
          lng: 14,
        }}
        isSaving={false}
        onSave={onSave}
        onSaveForPartners={onSaveForPartners}
        onProfile={vi.fn()}
        onClose={vi.fn()}
        onRestoreFocus={vi.fn()}
      />,
    )

    await userEvent.click(
      screen.getByRole("button", { name: "Nebo se podívej, kdo z okolí má stejné zájmy" }),
    )

    expect(onSaveForPartners).toHaveBeenCalledOnce()
    expect(onSave).not.toHaveBeenCalled()
    // the required way stays the main one
    expect(screen.getByRole("button", { name: /Uložit a ukázat akce/ })).toBeInTheDocument()
  })

  it("asks once, lightly, about Najdi parťáka: a labelled switch, on as given (PO 29. 11.)", async () => {
    const onChange = vi.fn()
    render(
      <OnboardingDecision
        interests={[{ id: "volleyball", slug: "volejbal", name: "Volejbal", keywords: [] }]}
        locality={{
          id: "p13",
          slug: "praha-13",
          name: "Praha 13",
          parentId: "p",
          lat: 50,
          lng: 14,
        }}
        isSaving={false}
        onSave={vi.fn()}
        onProfile={vi.fn()}
        partnerVisibility={{ isOn: true, onChange }}
        onClose={vi.fn()}
        onRestoreFocus={vi.fn()}
      />,
    )

    const control = screen.getByRole("switch", { name: "Ukazovat mě v Najdi parťáka" })
    expect(control).toBeChecked()
    expect(control).toHaveAccessibleDescription(
      "Lidé z okolí, které baví to co tebe, uvidí tvoje jméno, profilovou fotku (pokud ji ukazuješ všem), zájmy, přibližnou vzdálenost a počet společných akcí, nikdy přesné místo.",
    )
    expect(screen.getByText(/i tohle můžeš kdykoli změnit v Můj profil/)).toBeInTheDocument()

    await userEvent.click(control)

    expect(onChange).toHaveBeenCalledWith(false)
    // optional: saving never waits on it
    expect(screen.getByRole("button", { name: /Uložit a ukázat akce/ })).toBeEnabled()
  })

  it("can't be switched while the choice is being saved", () => {
    render(
      <OnboardingDecision
        interests={[{ id: "volleyball", slug: "volejbal", name: "Volejbal", keywords: [] }]}
        locality={{
          id: "p13",
          slug: "praha-13",
          name: "Praha 13",
          parentId: "p",
          lat: 50,
          lng: 14,
        }}
        isSaving
        onSave={vi.fn()}
        onProfile={vi.fn()}
        partnerVisibility={{ isOn: false, onChange: vi.fn() }}
        onClose={vi.fn()}
        onRestoreFocus={vi.fn()}
      />,
    )

    const control = screen.getByRole("switch", { name: "Ukazovat mě v Najdi parťáka" })
    expect(control).not.toBeChecked()
    expect(control).toBeDisabled()
  })

  it("without the switch, the note stays as it was", () => {
    render(
      <OnboardingDecision
        interests={[{ id: "volleyball", slug: "volejbal", name: "Volejbal", keywords: [] }]}
        locality={{
          id: "p13",
          slug: "praha-13",
          name: "Praha 13",
          parentId: "p",
          lat: 50,
          lng: 14,
        }}
        isSaving={false}
        onSave={vi.fn()}
        onProfile={vi.fn()}
        onClose={vi.fn()}
        onRestoreFocus={vi.fn()}
      />,
    )

    expect(screen.queryByRole("switch")).not.toBeInTheDocument()
    expect(
      screen.getByText("Lokalitu a zájmy můžeš kdykoli změnit v Můj profil."),
    ).toBeInTheDocument()
  })
})
