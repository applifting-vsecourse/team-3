import { useState } from "react"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { imageUrl } from "@/lib/image"
import { initials } from "@/lib/initials"

/**
 * The photo when the person shows it to this viewer (#64) — its small variant, 480 px is
 * plenty — else, or when it fails to load, the initials as on /profil.
 */
export function BandAvatar({ name, photoKey }: { name: string; photoKey: string | null }) {
  const [failed, setFailed] = useState<string>()
  const src = photoKey ? `${imageUrl(photoKey)}/small` : undefined
  return (
    <Avatar
      aria-hidden="true"
      className="size-12 border border-on-hero-muted md:size-16"
    >
      {src && failed !== src ? (
        <img
          src={src}
          alt=""
          className="size-full object-cover"
          onError={() => setFailed(src)}
        />
      ) : (
        <AvatarFallback className="bg-secondary text-body font-semibold text-secondary-foreground md:text-base">
          {initials(name)}
        </AvatarFallback>
      )}
    </Avatar>
  )
}
