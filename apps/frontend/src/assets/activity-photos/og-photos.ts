import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import type { Plugin } from "vite"

// The link preview of an event (#511, the backend's `event-link-preview.ts`) shows its activity's
// photo, as the event card does. In the bundle the photos have hashed names, so the build also
// writes each large one (960 × 640) at a stable `/og/aktivity/<slug>.webp`, from these same
// files: nothing duplicated in the repo. The backend mirrors the slugs (`activity-photo.ts`).
export const OG_PHOTOS_DIR = "og/aktivity"

const LARGE_PHOTO = /^(.+)-960\.webp$/

/** Which library file goes where in the build: `<slug>-960.webp` → `og/aktivity/<slug>.webp`. */
export function ogPhotoFiles(names: readonly string[]): { source: string; fileName: string }[] {
  return names.flatMap((name) => {
    const slug = LARGE_PHOTO.exec(name)?.[1]
    return slug ? [{ source: name, fileName: `${OG_PHOTOS_DIR}/${slug}.webp` }] : []
  })
}

/** The Vite plugin: emits the library's large photos at their stable paths, in `vite build` only. */
export function ogActivityPhotos(libraryDir: string): Plugin {
  return {
    name: "hobbyhub:og-activity-photos",
    apply: "build",
    generateBundle() {
      for (const { source, fileName } of ogPhotoFiles(readdirSync(libraryDir))) {
        this.emitFile({
          type: "asset",
          fileName,
          source: readFileSync(path.join(libraryDir, source)),
        })
      }
    },
  }
}
