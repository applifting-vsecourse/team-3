import react from "@vitejs/plugin-react"
import svgr from "vite-plugin-svgr"
import { configDefaults, defineConfig } from "vitest/config"

export default defineConfig({
  plugins: [react(), svgr()],
  // Vite 8 resolves tsconfig `paths` (the `@/` alias) natively.
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    globals: true,
    exclude: [...configDefaults.exclude, "e2e/**"],
    // .env.example switches the paid plan on for the demo (#354); tests stay on the default
    // (off) whatever the local .env says, and a component that needs it on takes a prop
    env: { VITE_PREMIUM_ENABLED: "false" },
  },
})
