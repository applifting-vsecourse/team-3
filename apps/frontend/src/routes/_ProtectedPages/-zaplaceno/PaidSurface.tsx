import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

import { TEST_PAYMENT_NOTE } from "@/features/premium/lib/checkout"

import { PaidConfetti } from "./PaidConfetti"

type PaidSurfaceProps = {
  /** Only a payment that went through is celebrated. */
  hasConfetti?: boolean
  /** Waiting: the little there is stands in the middle of the window's height. */
  isCentered?: boolean
  children: ReactNode
}

/**
 * What every state of „Zaplaceno“ stands on: the paid surface over the whole window under the
 * navigation, two big dimmed circles at its edges, the content in one narrow centred column
 * and, at the bottom, the reminder that no money moved.
 */
export function PaidSurface({
  hasConfetti = false,
  isCentered = false,
  children,
}: PaidSurfaceProps) {
  return (
    <div
      data-slot="paid-surface"
      className="relative flex min-h-[calc(100dvh-3.5rem)] grow flex-col items-center overflow-hidden on-plus px-4 pt-6 pb-bottom-nav xs:px-6 md:min-h-[calc(100dvh-4.5rem)] md:pt-12 md:pb-6 xs:max-md:[@media(min-height:700px)]:pt-16"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-28 -right-10 size-45 rounded-full bg-hero-pattern opacity-40 md:-top-58 md:right-20 md:size-80"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-6 -left-18 size-45 rounded-full bg-hero-pattern opacity-30 md:bottom-5 md:-left-30 md:size-80"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute top-12 -right-45 hidden size-80 rounded-full bg-hero-pattern opacity-30 md:block"
      />
      {hasConfetti ? <PaidConfetti /> : null}
      <div className="relative flex w-full max-w-[342px] grow flex-col items-center text-center md:max-w-[560px]">
        <div
          className={cn(
            "flex w-full flex-col items-center gap-4 xs:[@media(min-height:700px)]:gap-7",
            isCentered && "grow justify-center xs:gap-4",
          )}
        >
          {children}
        </div>
        <p className="relative mt-auto pt-4 text-sm text-on-hero-muted xs:[@media(min-height:700px)]:pt-8 xs:max-md:[@media(min-height:700px)]:top-3.5">
          {isCentered ? "Testovací platba, peníze se nestrhnou." : TEST_PAYMENT_NOTE}
        </p>
      </div>
    </div>
  )
}
