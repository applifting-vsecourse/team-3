import * as React from "react"
import { Switch as SwitchPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

/**
 * The kit's switch (`pnpm dlx shadcn@latest add switch`), adapted to DESIGN.md: no shadow (it
 * doesn't float), no dark: shades (light mode only, #297), the focus ring in the token's full
 * colour (#298), the dark green of the primary button when on (lime on white is ~1.1:1) and a
 * 44 × 24 track whose ::after stretches the target to 40 px high (Accessibility › 40 × 40).
 */
function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer group/switch relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-transparent transition-colors outline-none after:absolute after:inset-x-0 after:-inset-y-2 after:content-[''] focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-button-primary data-[state=unchecked]:bg-input",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-5 rounded-full bg-card ring-0 transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0.5 motion-reduce:transition-none"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
