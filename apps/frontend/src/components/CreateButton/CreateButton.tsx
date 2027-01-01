import { Link, type LinkProps } from "@tanstack/react-router"
import { Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type CreateButtonProps = {
  /** „Založit akci“, „Založit skupinu“ */
  label: string
  to: LinkProps["to"]
  /**
   * The page renders both, CSS shows one. `band`: beside the title from `md`, lime. `floating`: a
   * phone's, above the bottom navigation — outside the band, whose tokens would make it lime on
   * the light page.
   */
  placement: "band" | "floating"
  className?: string
}

/** A page's „Založit…“ (DESIGN.md › Založit akci). */
export function CreateButton({ label, to, placement, className }: CreateButtonProps) {
  const isFloating = placement === "floating"
  return (
    <Button
      asChild
      size="lg"
      data-toast-clear={isFloating ? "" : undefined}
      className={cn(
        "h-11",
        isFloating
          ? "fixed right-4 bottom-20 z-30 shadow-md md:hidden"
          : "hidden md:inline-flex md:px-6",
        className,
      )}
    >
      <Link to={to}>
        <Plus />
        {label}
      </Link>
    </Button>
  )
}
