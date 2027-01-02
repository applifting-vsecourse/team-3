import { useState } from "react"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { imageUrl } from "@/lib/image"
import { initials } from "@/lib/initials"
import { cn } from "@/lib/utils"

type PersonAvatarProps = {
  name: string
  /** „Ty“ in a list of people: `avatar-self`, without the outline — the fill alone has 3:1. */
  isSelf?: boolean
  /** The profile photo, its small variant; the initials without one or when it fails to load. */
  photoKey?: string | null
  /** `xl` where the page is about this one person, e.g. a request to decide. */
  size?: "lg" | "xl"
  className?: string
}

/**
 * The profile photo, or initials in a circle (Figma: Avatar, Ty=Ne / Ty=Ano): `secondary` with its `tile-border`
 * (the fill alone is 1.2:1 against the card, DESIGN.md › Colour). Decoration: the name
 * beside it or in its label says who it is.
 */
export function PersonAvatar({
  name,
  isSelf = false,
  photoKey,
  size = "lg",
  className,
}: PersonAvatarProps) {
  const [failed, setFailed] = useState<string>()
  const src = photoKey ? `${imageUrl(photoKey)}/small` : undefined
  return (
    <Avatar
      size={size}
      aria-hidden
      className={className}
    >
      {src && failed !== src ? (
        <img
          src={src}
          alt=""
          draggable={false}
          className="size-full object-cover"
          onError={() => setFailed(src)}
        />
      ) : (
        <AvatarFallback
          className={cn(
            "font-semibold",
            isSelf
              ? "bg-avatar-self text-avatar-self-foreground"
              : "border border-tile-border bg-secondary text-secondary-foreground",
          )}
        >
          {initials(name)}
        </AvatarFallback>
      )}
    </Avatar>
  )
}
