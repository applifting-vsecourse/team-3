import { activityPhoto } from "@/assets/activity-photos"
import { env } from "@/config/env"
import { api } from "@/lib/api-client"

/** The same limits as the API (`uploaded-image.ts`, #77): JPEG, PNG or WebP, at most 5 MB. */
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const
/** For the file picker's `accept`. */
export const IMAGE_ACCEPT = IMAGE_TYPES.join(",")

// The API's sentences, so the form and the server say the same
export const IMAGE_MESSAGES = {
  tooBig: "Obrázek je moc velký. Nahraj nejvýš 5 MB.",
  wrongType: "Tenhle soubor nejde použít. Nahraj obrázek ve formátu JPEG, PNG nebo WebP.",
} as const

/**
 * Why a picked file can't be uploaded, or null when it can. The browser's
 * type is only a first look: the API checks the file's content.
 */
export function imageProblem(file: Pick<File, "type" | "size">): string | null {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return IMAGE_MESSAGES.wrongType
  if (file.size > IMAGE_MAX_BYTES) return IMAGE_MESSAGES.tooBig
  return null
}

/** The longer edge a photo is shrunk to in the browser before the upload (QA-A193). */
export const IMAGE_SHRINK_EDGE = 2400

/**
 * A phone's photo as the upload takes it (QA-A193): a 48–50 Mpx picture of 8–15 MB is shrunk
 * here to 2400 px on its longer edge (JPEG 0.85, a PNG or WebP as WebP), as Luma does, instead of „Nahraj nejvýš 5 MB“
 * the user has nothing on the phone to act on. The server still resizes to 1600 px and keeps its
 * own limits. The file as it was where the browser can't do it (no createImageBitmap or canvas),
 * for a type that isn't a picture, and for one already small enough.
 */
export async function prepareImage(file: File): Promise<File> {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return file
  if (typeof createImageBitmap !== "function") return file
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
    const longer = Math.max(bitmap.width, bitmap.height)
    const scale = Math.min(1, IMAGE_SHRINK_EDGE / longer)
    if (scale === 1 && file.size <= IMAGE_MAX_BYTES) {
      bitmap.close()
      return file
    }
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const context = canvas.getContext("2d")
    if (!context) {
      bitmap.close()
      return file
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    // a PNG or WebP may be transparent (a poster, a group's logo): WebP keeps that, JPEG would
    // paint it black (review #704); a browser that can't encode WebP gives PNG, named so
    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp"
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85))
    if (!blob) return file
    const extension = { "image/jpeg": "jpg", "image/webp": "webp", "image/png": "png" }[blob.type]
    if (!extension) return file
    return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.${extension}`, {
      type: blob.type,
    })
  } catch {
    // a picture the browser can't decode: the API says why
    return file
  }
}

/** Where the API serves an uploaded image (GET /api/images/:key). */
export const imageUrl = (key: string): string =>
  `${env.VITE_API_URL.replace(/\/$/, "")}/images/${encodeURIComponent(key)}`

export type PhotoSource = { src: string; srcSet?: string }

/** The widths of an uploaded image's two sizes, as the backend stores them (`resize-image.ts`): what `srcSet` says. */
export const IMAGE_FULL_WIDTH = 1600
export const IMAGE_SMALL_WIDTH = 480

/**
 * The picture of an event or a group (DESIGN.md › Event card): its own upload
 * (#77), or else its activity's photo from the library; undefined without either.
 * An upload comes in two sizes, as the library's photos do: the card's `sizes`
 * pick the small one (480 px), the detail the full one (1600 px).
 */
export function photoOf(item: {
  activity: { slug: string }
  imageKey?: string | null
}): PhotoSource | undefined {
  if (item.imageKey) {
    const src = imageUrl(item.imageKey)
    return {
      src,
      srcSet: `${src}/small ${IMAGE_SMALL_WIDTH}w, ${src} ${IMAGE_FULL_WIDTH}w`,
    }
  }
  return activityPhoto(item.activity.slug)
}

/**
 * An upload on a slow phone connection takes longer than the API's usual 10 s, and the server
 * still resizes the picture after it arrives (QA-A192): 2 minutes before giving up.
 */
export const UPLOAD_TIMEOUT_MS = 120_000

/** What a form wants done with the event's or the group's own image after saving it. */
export type ImageChange = { kind: "keep" } | { kind: "set"; file: File } | { kind: "remove" }

/**
 * PUT `path` (…/image) with the file, or DELETE it, and the API's answer; null for „keep“.
 * The caller parses the answer with its own schema.
 */
export async function sendImageChange(path: string, change: ImageChange): Promise<unknown> {
  switch (change.kind) {
    case "set": {
      const body = new FormData()
      body.append("image", change.file)
      return api.put(path, { body, timeout: UPLOAD_TIMEOUT_MS }).json()
    }
    case "remove":
      return api.delete(path).json()
    case "keep":
      return null
  }
}
