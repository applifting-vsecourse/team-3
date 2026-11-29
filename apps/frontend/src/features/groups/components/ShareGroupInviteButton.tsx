import { UserPlus } from "lucide-react"

import { ShareLinkButton } from "@/components/ShareLinkButton/ShareLinkButton"

/** What the share sheet sends with the group's link. */
export const groupInviteText = (name: string): string => `Pojď do skupiny ${name} na HobbyHubu.`

/**
 * „Sdílet pozvánku“ on the group's management (QA-15): the device's share sheet wherever the
 * browser has one, desktop too, with a line of text — not a second „Kopírovat odkaz“, which the
 * empty list already offers. Without a share sheet it copies the link and says so.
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
