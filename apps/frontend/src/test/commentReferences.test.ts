import { readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { expect, it } from "vitest"

/** May only go down: lower it to the number the failed test prints after removing some. */
const MAX_REFERENCES = 1817

// a string is matched first, so „//“ or „#12“ inside one is not taken for a comment
const STRING_OR_COMMENT =
  /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`|\/\/[^\n]*|\/\*[\s\S]*?\*\//g

const countReferences = (source: string): number =>
  (source.match(STRING_OR_COMMENT) ?? [])
    .filter((part) => part.startsWith("/"))
    .reduce((count, comment) => count + (comment.match(/#\d{2,}\b/g)?.length ?? 0), 0)

it("counts numbers in comments only", () => {
  const source = [
    'it("joins (#12)", () => open("https://x.cz/#34"))',
    "// a reason (#56, review #78)",
    "{/* another",
    "    line (#90) */}",
  ].join("\n")
  expect(countReferences(source)).toBe(3)
})

// AGENTS.md › Frontend code: a comment says why; the issue and the review are in `git blame`.
// The old numbers go when the line next to them changes, this keeps new ones out.
it("comments get no new issue or review numbers", () => {
  const src = resolve(process.cwd(), "src")
  const count = (readdirSync(src, { recursive: true }) as string[])
    .filter((path) => /\.tsx?$/.test(path))
    .reduce((sum, path) => sum + countReferences(readFileSync(join(src, path), "utf8")), 0)
  expect(
    count,
    "a comment got an issue or review number: write the reason without it",
  ).toBeLessThanOrEqual(MAX_REFERENCES)
})
