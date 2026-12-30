/// <reference types="vitest" />
import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import { TanStackRouterVite } from "@tanstack/router-plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"
import { checker } from "vite-plugin-checker"
import svgr from "vite-plugin-svgr"

import { ogActivityPhotos } from "./src/assets/activity-photos/og-photos"

const DEV_PORT = 3050

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_")
  // index.html's og:image needs an absolute URL (#475). An older .env without it gets the dev
  // server's own origin; Vite reads process.env after this file, so %VITE_PUBLIC_URL% is set.
  if (!env.VITE_PUBLIC_URL) {
    process.env.VITE_PUBLIC_URL = `http://localhost:${DEV_PORT}`
  }

  return {
    plugins: [
      TanStackRouterVite({ target: "react", autoCodeSplitting: true }),
      react(),
      tailwindcss(),
      svgr(),
      // the activity photos at a stable /og/aktivity/<slug>.webp for link previews (#511)
      ogActivityPhotos(fileURLToPath(new URL("./src/assets/activity-photos", import.meta.url))),
      checker({
        // the end-to-end test builds what lint:check and type:check have already passed
        enableBuild: process.env.SKIP_BUILD_CHECKS !== "true",
        typescript: true,
        eslint: {
          useFlatConfig: true,
          lintCommand: 'eslint "./src/**/*.{ts,tsx,js,cjs,mjs}"',
          // errors only: the warnings (long functions, several components in a file) are
          // split as files get touched, and their count would sit over the phone's bottom nav
          dev: { logLevel: ["error"] },
        },
        overlay: { initialIsOpen: false },
      }),
    ],
    // Vite 8 resolves tsconfig `paths` (the `@/` alias) natively.
    resolve: { tsconfigPaths: true },
    server: {
      port: DEV_PORT,
      // Fail loudly instead of silently moving to 3001, which the backend's
      // CORS allow-list would then reject with an opaque browser error.
      strictPort: true,
      allowedHosts: env.VITE_ALLOWED_HOSTS ? env.VITE_ALLOWED_HOSTS.split(",") : [],
    },
    build: { outDir: "build" },
  }
})
