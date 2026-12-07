import { describe, expect, it, vi } from "vitest"

import { activityPhoto } from "@/assets/activity-photos"
import { env } from "@/config/env"
import { api } from "@/lib/api-client"
import {
  IMAGE_MAX_BYTES,
  IMAGE_MESSAGES,
  imageProblem,
  photoOf,
  prepareImage,
  sendImageChange,
  UPLOAD_TIMEOUT_MS,
} from "@/lib/image"

describe("imageProblem", () => {
  it.each(["image/jpeg", "image/png", "image/webp"])("takes %s up to 5 MB", (type) => {
    expect(imageProblem({ type, size: IMAGE_MAX_BYTES })).toBeNull()
  })

  it("refuses a file over 5 MB and says why", () => {
    expect(imageProblem({ type: "image/png", size: IMAGE_MAX_BYTES + 1 })).toBe(
      IMAGE_MESSAGES.tooBig,
    )
  })

  it.each(["image/svg+xml", "image/gif", "image/heic", "application/pdf", ""])(
    "refuses %j and names the formats it takes",
    (type) => {
      expect(imageProblem({ type, size: 1000 })).toBe(IMAGE_MESSAGES.wrongType)
    },
  )
})

describe("photoOf", () => {
  const slug = "deskove-hry"

  it("is the event's or the group's own upload when there is one (#77)", () => {
    const src = `${env.VITE_API_URL.replace(/\/$/, "")}/images/abc-123`
    // two sizes, as the library's photos: a card's `sizes` pick the small one
    expect(photoOf({ activity: { slug }, imageKey: "abc-123" })).toEqual({
      src,
      srcSet: `${src}/small 480w, ${src} 1600w`,
    })
  })

  it("is the activity's photo without one", () => {
    expect(photoOf({ activity: { slug }, imageKey: null })).toBe(activityPhoto(slug))
    expect(photoOf({ activity: { slug } })).toBe(activityPhoto(slug))
  })
})

describe("prepareImage: a big phone photo is shrunk, not refused (QA-A193)", () => {
  const photo = (size: number) =>
    new File([new Uint8Array(size)], "IMG_2041.jpeg", { type: "image/jpeg" })

  it("shrinks 8160 × 6120 to 2400 px on the longer edge, as a JPEG", async () => {
    const drawImage = vi.fn()
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(() => Promise.resolve({ width: 8160, height: 6120, close: vi.fn() })),
    )
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({ drawImage } as never)
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((done) => done(new Blob(["x"], { type: "image/jpeg" })))

    const shrunk = await prepareImage(photo(12 * 1024 * 1024))

    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2400, 1800)
    expect(shrunk.type).toBe("image/jpeg")
    expect(shrunk.name).toBe("IMG_2041.jpg")
    expect(imageProblem(shrunk)).toBeNull()
    getContext.mockRestore()
    toBlob.mockRestore()
    vi.unstubAllGlobals()
  })

  it("a big PNG stays transparent: it is asked for as WebP, never JPEG (review #704)", async () => {
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(() => Promise.resolve({ width: 6000, height: 3000, close: vi.fn() })),
    )
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({ drawImage: vi.fn() } as never)
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((done, type) => done(new Blob(["x"], { type })))
    const poster = new File([new Uint8Array(9 * 1024 * 1024)], "plakat.png", { type: "image/png" })

    const shrunk = await prepareImage(poster)

    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), "image/webp", 0.85)
    expect(shrunk.type).toBe("image/webp")
    expect(shrunk.name).toBe("plakat.webp")
    getContext.mockRestore()
    toBlob.mockRestore()
    vi.unstubAllGlobals()
  })

  it("keeps a small photo, and any file where the browser can't shrink it", async () => {
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(() => Promise.resolve({ width: 1200, height: 800, close: vi.fn() })),
    )
    const small = photo(200_000)
    expect(await prepareImage(small)).toBe(small)
    vi.unstubAllGlobals()

    vi.stubGlobal("createImageBitmap", undefined)
    const big = photo(12 * 1024 * 1024)
    expect(await prepareImage(big)).toBe(big)
    vi.unstubAllGlobals()
  })
})

describe("sendImageChange: the upload's time (QA-A192)", () => {
  it("gives a slow phone 2 minutes, not the API's 10 s", async () => {
    const put = vi.spyOn(api, "put").mockReturnValue({ json: () => Promise.resolve({}) } as never)
    const file = new File(["x"], "plakat.jpg", { type: "image/jpeg" })

    await sendImageChange("events/e1/image", { kind: "set", file })

    expect(put).toHaveBeenCalledWith(
      "events/e1/image",
      expect.objectContaining({ timeout: UPLOAD_TIMEOUT_MS }),
    )
    expect(UPLOAD_TIMEOUT_MS).toBe(120_000)
    put.mockRestore()
  })
})
