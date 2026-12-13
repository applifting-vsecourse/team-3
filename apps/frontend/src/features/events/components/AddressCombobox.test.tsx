import { Profiler, useState } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { AddressCombobox } from "@/features/events/components/AddressCombobox"

const letenska = {
  type: "Feature",
  geometry: { type: "Point", coordinates: [14.4045, 50.0893] },
  properties: {
    street: "Letenská",
    housenumber: "525/15",
    district: "Malá Strana",
    city: "Praha",
    osm_key: "building",
    countrycode: "CZ",
  },
}

/**
 * The field as a form holds it, with a button that sets the value from outside, as a reset
 * or a loaded draft does. `onCommit` gets the field's `aria-expanded` after every commit.
 */
function Field({ onCommit }: { onCommit: (expanded: string | null) => void }) {
  const [value, setValue] = useState("")
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  )
  return (
    <QueryClientProvider client={queryClient}>
      <label htmlFor="adresa">Adresa</label>
      <Profiler
        id="adresa"
        onRender={() =>
          onCommit(document.getElementById("adresa")?.getAttribute("aria-expanded") ?? null)
        }
      >
        <AddressCombobox
          id="adresa"
          value={value}
          onChange={setValue}
          near={{ lat: 50.08, lng: 14.42 }}
          onPick={(suggestion) => setValue(suggestion.address)}
        />
      </Profiler>
      <button
        type="button"
        onClick={() => setValue("Náměstí Míru 1")}
      >
        Načíst koncept
      </button>
    </QueryClientProvider>
  )
}

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(Response.json({ type: "FeatureCollection", features: [letenska] })),
    ),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("AddressCombobox", () => {
  it("keeps the suggestions open while you type: your own text is not a change from outside", async () => {
    const user = userEvent.setup()
    render(<Field onCommit={vi.fn()} />)

    await user.type(screen.getByRole("combobox", { name: "Adresa" }), "Letenská")

    expect(await screen.findByRole("option", { name: /Letenská 525\/15/ })).toBeInTheDocument()
    expect(screen.getByRole("combobox", { name: "Adresa" })).toHaveAttribute(
      "aria-expanded",
      "true",
    )
  })

  it("closes the suggestions in the same render when the value comes from outside", async () => {
    const user = userEvent.setup()
    const commits: (string | null)[] = []
    render(<Field onCommit={(expanded) => commits.push(expanded)} />)
    await user.type(screen.getByRole("combobox", { name: "Adresa" }), "Letenská")
    await screen.findByRole("option", { name: /Letenská 525\/15/ })

    commits.length = 0
    await user.click(screen.getByRole("button", { name: "Načíst koncept" }))

    const field = screen.getByRole("combobox", { name: "Adresa" })
    expect(field).toHaveValue("Náměstí Míru 1")
    expect(field).toHaveAttribute("aria-expanded", "false")
    // an effect would commit the new value with the old list open first, then close it
    expect(commits.length).toBeGreaterThan(0)
    expect(commits).not.toContain("true")
  })
})
