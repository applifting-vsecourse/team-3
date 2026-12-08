import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { ActivityPhoto } from "./ActivityPhoto"

describe("ActivityPhoto: the organizer's poster (QA-A194)", () => {
  it("opens whole, uncropped, with its name for a screen reader", async () => {
    await renderWithRouter(
      <ActivityPhoto
        slug="florbal"
        photo={{ src: "https://api.example/images/k1" }}
        fullLabel="Obrázek akce Turnaj"
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: "Celý obrázek" }))

    const dialog = await screen.findByRole("dialog", { name: "Obrázek akce Turnaj" })
    expect(dialog.querySelector("img")).toHaveAttribute("alt", "Obrázek akce Turnaj")
    expect(dialog.querySelector("img")).toHaveClass("object-contain")
  })

  it("the library's photo stays decoration, with nothing to open", async () => {
    await renderWithRouter(<ActivityPhoto slug="florbal" />)

    expect(screen.queryByRole("button", { name: "Celý obrázek" })).toBeNull()
  })
})
