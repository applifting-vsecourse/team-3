/**
 * The mark's drawing on its 28 × 28 grid (Figma Logo/Mark): three dots and the ring of the
 * missing one. `LogoMark` draws it as SVG, the share image (`drawShareCard`) on a canvas — one
 * geometry, so the two never drift apart.
 */
export const LOGO_GRID = 28

export const LOGO_DOTS = [
  [7, 7],
  [21, 7],
  [7, 21],
] as const

/** On the dark band (Figma Pozadí=Tmavé): cream dots, a lime ring. */
export const LOGO_ON_HERO = { dotRadius: 5, ring: { cx: 21, cy: 21, r: 3.9, strokeWidth: 2.2 } }
