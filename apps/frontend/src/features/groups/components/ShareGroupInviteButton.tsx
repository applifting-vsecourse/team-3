import { UserPlus } from "lucide-react"

import { ShareLinkButton } from "@/components/ShareLinkButton/ShareLinkButton"

/** What the share sheet sends with the group's link. */
export const groupInviteText = (name: string): string => `Pojď do skupiny ${name} na HobbyHubu.`

/**
 * „Sdílet pozvánku“ in a member's bar on the group's page (#469): the device's share sheet with
 * the group's page wherever the browser has one, desktop too, with a line of text; without one it
 * copies the link and says so. The admins invite from „Pozvat do skupiny“ instead (#352).
 */
export function ShareGroupInviteButton({
  path,
  name,
  variant,
  className,
}: {
  /** The group's page. */
  path: string
  name: string
  variant: "default" | "outline"
  className?: string
}) {
  return (
    <ShareLinkButton
      path={path}
      title={name}
      text={groupInviteText(name)}
      label="Sdílet pozvánku"
      icon={UserPlus}
      shouldUseShareSheet
      variant={variant}
      className={className}
    />
  )
}
