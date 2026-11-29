import { readFileSync, statSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

// Link previews (#475): crawlers read index.html as it is, without running the app.
const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8")

const metaOf = (key: string): string | undefined => {
  const tag = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .map(([match]) => match)
    .find((match) => new RegExp(`\\b(?:property|name)="${key}"`).test(match))
  return tag ? /\bcontent="([^"]*)"/.exec(tag)?.[1] : undefined
}

describe("link preview tags in index.html (#475)", () => {
  it("has the Open Graph and Twitter tags", () => {
    expect(metaOf("og:site_name")).toBe("HobbyHub")
    expect(metaOf("og:type")).toBe("website")
    expect(metaOf("og:locale")).toBe("cs_CZ")
    expect(metaOf("og:title")).toBe("HobbyHub – akce a parťáci na koníčky")
    expect(metaOf("og:description")).toBe(metaOf("description"))
    expect(metaOf("og:image:width")).toBe("1200")
    expect(metaOf("og:image:height")).toBe("630")
    expect(metaOf("og:image:alt")).toBe("Logo HobbyHub na zeleném pozadí")
    expect(metaOf("twitter:card")).toBe("summary_large_image")
  })

  it("the image is an absolute URL from the build's VITE_PUBLIC_URL", () => {
    expect(metaOf("og:image")).toBe("%VITE_PUBLIC_URL%/og-hobbyhub.png")
  })

  it("the image is a 1200 × 630 PNG under 300 kB", () => {
    const path = resolve(process.cwd(), "public/og-hobbyhub.png")
    const png = readFileSync(path)
    expect(png.subarray(1, 4).toString("ascii")).toBe("PNG")
    // IHDR: width and height right after the signature and the chunk header
    expect(png.readUInt32BE(16)).toBe(1200)
    expect(png.readUInt32BE(20)).toBe(630)
    expect(statSync(path).size).toBeLessThan(300 * 1024)
  })
})

// nginx.conf's two maps as nginx reads them (review #478): the crawler regex and the key that
// sends to the preview. Not nginx itself – `nginx -t` and curl on staging check that.
const nginxConf = readFileSync(resolve(process.cwd(), "nginx.conf"), "utf8")
const botPattern = /map \$http_user_agent \$is_preview_bot \{[^}]*"~\*([^"]+)" 1;/.exec(
  nginxConf,
)?.[1]
const toPreviewKey = /map "\$is_preview_bot:\$arg_z" \$invite_to_preview \{[^}]*"([^"]*)" 1;/.exec(
  nginxConf,
)?.[1]
const goesToPreview = (userAgent: string, z = "") =>
  `${new RegExp(botPattern ?? "(?!)", "i").test(userAgent) ? 1 : 0}:${z}` === toPreviewKey

// real User-Agents: iMessage's and Viber's as their sources quote them
const IMESSAGE =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0"
const VIBER =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_4) AppleWebKit/537.36 (KHTML, like Gecko) QtWebEngine/5.6.0 Chrome/45.0.2454.101 Safari/537.36 Viber"
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36"

describe("which invite links nginx sends to the preview (#475, review #478)", () => {
  it("link-preview crawlers, Viber's too, go to the preview", () => {
    expect(goesToPreview("facebookexternalhit/1.1")).toBe(true)
    expect(goesToPreview("WhatsApp/2.23.20.0 A")).toBe(true)
    expect(goesToPreview(IMESSAGE)).toBe(true)
    expect(goesToPreview(VIBER)).toBe(true)
  })

  it("a person's browser and Apple's search crawler get the SPA", () => {
    expect(goesToPreview(CHROME)).toBe(false)
    expect(
      goesToPreview("Mozilla/5.0 (compatible; Applebot/0.1; +http://www.apple.com/go/applebot)"),
    ).toBe(false)
  })

  it("from the preview (z=nahled) no one is sent back: no loop", () => {
    expect(goesToPreview(VIBER, "nahled")).toBe(false)
    expect(goesToPreview("facebookexternalhit/1.1", "nahled")).toBe(false)
  })
})
