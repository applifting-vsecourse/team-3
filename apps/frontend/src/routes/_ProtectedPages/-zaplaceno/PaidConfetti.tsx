import { cn } from "@/lib/utils"

// Keep the centre clear. On narrow screens the only safe space for wider
// decoration is above the first line of text, on either side of the badge.
const PIECES = [
  "left-[46%] top-5 size-2.5 rounded-full bg-hero-pattern max-xs:hidden",
  "left-[54%] top-8 rotate-[-8deg] bg-primary max-xs:hidden",
  "left-[12%] top-20 -rotate-[30deg] bg-primary max-xs:top-6",
  "left-[17%] top-26 -rotate-[64deg] bg-plus-accent max-xs:top-12",
  "right-[19%] top-20 rotate-[80deg] bg-primary max-xs:top-6",
  "right-[7%] top-20 rotate-[30deg] bg-primary max-xs:top-12",
  "left-[5%] top-36 size-2.5 rounded-full bg-primary max-xs:hidden",
  "left-[14%] top-46 -rotate-[35deg] bg-plus-accent max-xs:hidden",
  "left-1 top-[31%] rotate-[105deg] bg-primary",
  "left-0 top-[35%] size-3 rounded-full bg-primary",
  "right-1 top-[39%] rotate-12 bg-hero-pattern",
  "left-1 top-[61%] size-3 rounded-full bg-primary",
  "right-1 top-[70%] rotate-45 bg-plus-accent",
  "left-[9%] bottom-41 [@media(max-height:779px)]:hidden rotate-6 bg-hero-pattern max-xs:hidden",
  "left-[18%] bottom-42 [@media(max-height:779px)]:hidden -rotate-45 bg-primary max-xs:hidden",
  "right-[26%] bottom-40 [@media(max-height:779px)]:hidden rotate-[33deg] bg-plus-accent max-xs:hidden",
  "right-[17%] bottom-36 [@media(max-height:779px)]:hidden rotate-[38deg] bg-plus-accent max-xs:hidden",
  "left-[10%] bottom-[21%] rotate-45 bg-primary max-lg:hidden",
  "right-[17%] bottom-[24%] -rotate-45 bg-plus-accent max-lg:hidden",
  "left-[15%] top-[35%] rotate-12 bg-hero-pattern max-lg:hidden",
  "right-[11%] top-[51%] rotate-45 bg-primary max-lg:hidden",
  "left-[4%] top-[48%] -rotate-12 bg-plus-accent max-lg:hidden",
  "right-[7%] top-[84%] rotate-12 bg-hero-pattern max-lg:hidden",
  "left-[20%] top-[60%] -rotate-45 bg-primary max-lg:hidden",
  "right-[20%] top-[28%] rotate-45 bg-plus-accent max-lg:hidden",
] as const

/**
 * Green and cream confetti over a payment that went through. Decoration only. They fall in
 * once; with reduced motion they simply lie where they end.
 */
export function PaidConfetti() {
  return (
    <div
      aria-hidden
      data-slot="paid-confetti"
      className="pointer-events-none absolute inset-0"
    >
      {PIECES.map((piece) => (
        <span
          key={piece}
          className={cn(
            "absolute h-3.5 w-1.5 rounded-sm motion-safe:delay-200 motion-safe:duration-700 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-8",
            piece,
          )}
        />
      ))}
    </div>
  )
}
