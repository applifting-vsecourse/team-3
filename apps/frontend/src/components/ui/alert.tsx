import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

// One look for every tone: a white card, and only the icon's tile says which kind it is. The tile
// spans the rows of the title and the text, so a title alone stands in its middle.
const alertVariants = cva(
  "relative grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 rounded-2xl border border-card-border bg-card p-4 text-sm text-card-foreground has-[>svg]:grid-cols-[calc(var(--spacing)*10)_1fr] has-[>svg]:grid-rows-[auto_1fr] has-[>svg]:gap-x-3 [&>svg]:row-span-2 [&>svg]:size-10 [&>svg]:rounded-xl [&>svg]:border [&>svg]:p-[9px] [&>svg+*:last-child]:row-span-2 [&>svg+*:last-child]:self-center",
  {
    variants: {
      variant: {
        default: "",
        // the red hairline stays without an icon too; the form errors have none
        destructive:
          "border-destructive [&>svg]:border-destructive [&>svg]:bg-destructive [&>svg]:text-destructive-foreground",
        info: "[&>svg]:border-tile-border [&>svg]:bg-secondary [&>svg]:text-secondary-foreground",
        neutral: "[&>svg]:border-card-border [&>svg]:bg-muted [&>svg]:text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
)

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      // only an error interrupts a screen reader; a note or a state is read in its place (QA-A174,
      // ARIA APG: role=alert is for important, time-sensitive messages)
      role={variant === "destructive" ? "alert" : undefined}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      // wraps: a long title (a refusal from the API) is read whole, also at 320 px (QA-A174)
      className={cn("col-start-2 text-[0.9375rem] font-semibold", className)}
      {...props}
    />
  )
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        // alone it is the whole message (a form's error), so it is not the quiet second line
        "col-start-2 grid justify-items-start gap-1 text-sm text-muted-foreground only:text-foreground [&_p]:leading-relaxed",
        className,
      )}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription }
