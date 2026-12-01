import { readFileSync } from "node:fs"
import { resolve } from "node:path"

// #575: the header (`sticky top-0`) sticks to the nearest scroll container. html scrolls the page
// (overflow-y: scroll, #319), so a body with its own overflow becomes a scroll container that
// never scrolls — and the header scrolls away with the page. A Radix menu or dialog gives the
// body `overflow: hidden !important` while open (react-remove-scroll-bar, body[data-scroll-locked]):
// the avatar menu opened further down a page took the header, and itself, off screen.
const css = readFileSync(resolve(process.cwd(), "src/styles/global.css"), "utf8")
const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "")

function declarations(selector: RegExp): string[] {
  return [...withoutComments.matchAll(new RegExp(`${selector.source}\\s*\\{([^}]*)\\}`, "g"))].map(
    (match) => match[1] ?? "",
  )
}

describe("the sticky header's scroll container (#575)", () => {
  it("html scrolls the page itself, so the body's overflow isn't passed to the viewport", () => {
    expect(declarations(/(?:^|\n)\s*html/).join("")).toMatch(/overflow-y:\s*scroll/)
  })

  it("a scroll lock leaves the body's overflow visible, so the body never becomes a scroll container", () => {
    // html body[…] outranks the library's body[…]; both !important, ours in a layer, which wins too
    const locked = declarations(/html body\[data-scroll-locked\]/).join("")
    expect(locked).toMatch(/overflow:\s*visible\s*!important/)
  })

  it("no other rule gives the body an overflow", () => {
    const body = declarations(/(?:^|\n|\})\s*body/).join("")
    expect(body).not.toMatch(/overflow/)
  })
})
