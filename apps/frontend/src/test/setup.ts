import "@testing-library/jest-dom/vitest"

import { vi } from "vitest"

// Browser APIs jsdom lacks but Radix popovers and cmdk lists call.
globalThis.ResizeObserver ??= class {
  observe = vi.fn()
  unobserve = vi.fn()
  disconnect = vi.fn()
}
Object.defineProperty(Element.prototype, "scrollIntoView", { value: vi.fn(), configurable: true })
// The router restores scroll on navigation (renderWithRouter).
Object.defineProperty(window, "scrollTo", { value: vi.fn(), configurable: true })
// jsdom answers media queries as a 1024 px wide window since 31.1. The tests start without
// matchMedia, which the app takes as a phone; one about the desktop stubs it (stubResizableWindow).
Reflect.deleteProperty(window, "matchMedia")
