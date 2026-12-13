import { afterEach, describe, expect, it } from "vitest"

import { focusAfterRemoval } from "./focusAfterRemoval"

const list = () => {
  document.body.innerHTML = `
    <section>
      <h2>Žádosti</h2>
      <ul>
        <li id="a"><button>Přijmout</button></li>
        <li id="b"><button>Přijmout</button></li>
      </ul>
    </section>`
  return {
    a: document.getElementById("a")!,
    b: document.getElementById("b")!,
  }
}

afterEach(() => {
  document.body.innerHTML = ""
})

describe("focusAfterRemoval (QA-A172)", () => {
  it("moves on to the next row's button once the row is gone", () => {
    const { a, b } = list()
    const moveFocus = focusAfterRemoval(a)
    a.remove()

    moveFocus()

    expect(document.activeElement).toBe(b.querySelector("button"))
  })

  it("the last row gone: the list's heading, never <body>", () => {
    const { a, b } = list()
    b.remove()
    const moveFocus = focusAfterRemoval(a)
    a.remove()

    moveFocus()

    expect(document.activeElement).toBe(document.querySelector("h2"))
    expect(document.querySelector("h2")).toHaveAttribute("tabindex", "-1")
  })

  it("a list that goes with its last row: what stays, not the heading going along", () => {
    const { a, b } = list()
    b.remove()
    const panel = document.createElement("div")
    panel.tabIndex = -1
    document.body.append(panel)
    const moveFocus = focusAfterRemoval(a, panel)
    a.remove()

    moveFocus()

    expect(document.activeElement).toBe(panel)
  })
})
