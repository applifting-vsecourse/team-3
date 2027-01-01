import { type ComponentType } from "react"

import { Button } from "@/components/ui/button"

export type ShareTarget = { icon: ComponentType<{ className?: string }>; label: string } & (
  { href: string; onClick?: never } | { onClick: () => void; href?: never }
)

/**
 * One target (Strava's row): a round icon with its name under it. The button is the whole
 * column — the circle is its picture, so the button keeps the kit's radius. A web page opens in
 * a new tab; an app's link (`sms:`, `mailto:`) in place.
 */
export function ShareRoundAction({ icon: Icon, label, onClick, href }: ShareTarget) {
  const content = (
    <>
      <span
        aria-hidden
        className="flex size-12 items-center justify-center rounded-full border border-control-border bg-card text-foreground"
      >
        <Icon className="size-5" />
      </span>
      {label}
    </>
  )
  const className =
    "h-auto w-full max-w-20 flex-col justify-start gap-2 px-0 py-2 text-center text-xs leading-tight font-medium whitespace-normal"
  if (href) {
    const isWeb = href.startsWith("https:")
    return (
      <Button
        variant="ghost"
        className={className}
        asChild
      >
        <a
          href={href}
          {...(isWeb ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {content}
        </a>
      </Button>
    )
  }
  return (
    <Button
      variant="ghost"
      className={className}
      onClick={onClick}
    >
      {content}
    </Button>
  )
}
