import type { ComponentProps, ComponentType } from "react"
import { Share } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"

/** The page's full address, for sharing or copying. */
export function absoluteLink(path: string): string {
  return new URL(path, window.location.origin).href
}

/**
 * Shares a page's link: the phone's share sheet where there is one (when asked for), otherwise it
 * copies the link with a toast. The buttons below and the group's „Sdílet stránku skupiny“
 * (#352) share the one way.
 */
export async function shareLink({
  path,
  title,
  text,
  shouldUseShareSheet = false,
}: {
  path: string
  title: string
  text?: string
  shouldUseShareSheet?: boolean
}): Promise<void> {
  const url = absoluteLink(path)
  if (shouldUseShareSheet && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, url, ...(text ? { text } : {}) })
      return
    } catch (error) {
      // dismissing the share sheet is not an error worth a toast
      if (error instanceof DOMException && error.name === "AbortError") return
      // a sheet the browser refused (no permission, nothing to share to): the link is copied
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    toast.success("Odkaz je zkopírovaný.")
  } catch {
    toast.error("Odkaz se nepodařilo zkopírovat.")
  }
}

type ShareLinkButtonProps = {
  /** The page shared, e.g. `/akce/abc` — built by the caller, never the current URL. */
  path: string
  /** The title the phone's share sheet shows. */
  title: string
  /** A message the share sheet sends with the link (the invite's, #406); the copy is the link alone. */
  text?: string
  label: string
  /** The phone's own share sheet where there is one; otherwise the link is copied. */
  shouldUseShareSheet?: boolean
  /** By default a quiet ghost in a bar (with the share sheet), an outline elsewhere. */
  variant?: "default" | "outline" | "ghost"
  icon?: ComponentType
  className?: string
  /** The kit's Button by default; `BandButton` on a dark band, so its look stays in one place. */
  button?: ComponentType<ComponentProps<typeof Button>>
}

/**
 * Shares a page's link (Figma A-05, D-03, D-07; #371): the share sheet on a phone, or copies
 * it with a toast. Event and group sharing use it, and „Kopírovat odkaz“ under an empty list.
 */
export function ShareLinkButton({
  path,
  title,
  text,
  label,
  shouldUseShareSheet = false,
  variant,
  icon: Icon = Share,
  className,
  button: ButtonComponent = Button,
}: ShareLinkButtonProps) {
  const share = () => shareLink({ path, title, text, shouldUseShareSheet })

  const isBarButton = shouldUseShareSheet && variant === undefined
  return (
    <ButtonComponent
      variant={variant ?? (isBarButton ? "ghost" : "outline")}
      size={isBarButton ? "sm" : "lg"}
      className={className}
      onClick={() => void share()}
    >
      <Icon />
      {label}
    </ButtonComponent>
  )
}
