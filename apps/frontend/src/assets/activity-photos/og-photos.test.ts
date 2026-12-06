import { readdirSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"

import { ogActivityPhotos, ogPhotoFiles } from "./og-photos"

const LIBRARY = path.resolve(__dirname)

describe("ogPhotoFiles", () => {
  it("maps each large photo to its stable path, and nothing else", () => {
    expect(ogPhotoFiles(["beh-480.webp", "beh-960.webp", "README.md", "index.ts"])).toEqual([
      { source: "beh-960.webp", fileName: "og/aktivity/beh.webp" },
    ])
  })
})

describe("ogActivityPhotos", () => {
  it("emits every activity's large photo into the build", () => {
    const emitFile = vi.fn<(file: { type: string; fileName: string; source: Uint8Array }) => void>()
    const plugin = ogActivityPhotos(LIBRARY)
    const generateBundle = plugin.generateBundle as unknown as (this: {
      emitFile: typeof emitFile
    }) => void

    generateBundle.call({ emitFile })

    const slugs = readdirSync(LIBRARY).filter((name) => name.endsWith("-960.webp"))
    expect(emitFile).toHaveBeenCalledTimes(slugs.length)
    const volejbal = emitFile.mock.calls.find(
      ([file]) => file.fileName === "og/aktivity/volejbal.webp",
    )?.[0]
    expect(volejbal?.type).toBe("asset")
    expect(volejbal?.source.byteLength).toBeGreaterThan(0)
    expect(plugin.apply).toBe("build")
  })
})
