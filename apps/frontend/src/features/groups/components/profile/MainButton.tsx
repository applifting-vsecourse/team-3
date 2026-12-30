import { type ComponentProps } from "react"

import { Button } from "@/components/ui/button"

export function MainButton(props: ComponentProps<typeof Button>) {
  return (
    <Button
      size="lg"
      className="h-11 w-full"
      {...props}
    />
  )
}
