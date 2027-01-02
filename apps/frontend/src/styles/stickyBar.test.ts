import { readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"

// On a phone the page's scroll padding keeps a focused control clear of the bottom navigation and
// of the page's bar over it. The bar's own buttons stand in that padding: without the opposite
// margin the browser scrolls the page each time one of them gets the focus back from a window.
// jsdom doesn't scroll, so the rule and the mark it hangs on are checked in the sources.
const src = resolve(process.cwd(), "src")
const css = readFileSync(join(src, "styles/global.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "")

describe("the focus in a phone's sticky bar doesn't scroll the page", () => {
  it("the bar's controls take back exactly the page's scroll padding", () => {
    expect(css).toMatch(/html\s*\{[^}]*scroll-padding-bottom:\s*var\(--bottom-clearance\);/)
    expect(css).toMatch(
      /main \[data-toast-clear\] \*\s*\{\s*scroll-margin-bottom:\s*calc\(-1 \* var\(--bottom-clearance\)\);/,
    )
  })

  it("every bar stuck above the bottom navigation has the mark the rule hangs on", () => {
    const bars = readdirSync(src, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
      .map((file) => ({ file, code: readFileSync(join(src, file), "utf8") }))
      .filter(({ code }) => /\bsticky (?:max-md:)?bottom-16\b/.test(code))

    expect(bars.length).toBeGreaterThan(0)
    expect(bars.filter(({ code }) => !code.includes("data-toast-clear"))).toEqual([])
  })
})
