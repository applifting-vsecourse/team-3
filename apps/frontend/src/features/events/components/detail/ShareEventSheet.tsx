import { useState } from "react"

import {
  canShareFiles,
  canShareLink,
  shareTargetIds,
  type SharePlatform,
} from "@/features/events/lib/shareActions"

import { CopyLinkField } from "./CopyLinkField"
import { ShareCarousel } from "./ShareCarousel"
import type { ShareContent } from "./ShareTargets"
import { ShareTargets } from "./ShareTargets"

type ShareEventSheetProps = ShareContent & {
  /** A phone's targets (the apps) or a computer's (the web pages); see `shareTargetIds`. */
  platform: SharePlatform
}

/**
 * What the share sheet holds (DESIGN.md › Share sheet), Strava's „Share Activity“: the images in
 * a carousel with dots, then „Sdílet do“ — round targets with their names. The image a target
 * sends is the one in view. On a computer the link to copy comes first, in its field.
 */
export function ShareEventSheet({ platform, title, message, url, images }: ShareEventSheetProps) {
  const [current, setCurrent] = useState(0)
  const image = images?.[Math.min(current, images.length - 1)]
  const canShareImage = image !== undefined && canShareFiles(image.file)
  const targets = shareTargetIds(platform, {
    hasImage: image !== undefined,
    canShareLink: canShareLink(),
    canShareImage,
  })

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <ShareCarousel
        images={images}
        current={current}
        onCurrentChange={setCurrent}
      />
      {platform === "desktop" ? <CopyLinkField url={url} /> : null}
      <ShareTargets
        targets={targets}
        image={image}
        title={title}
        message={message}
        url={url}
        platform={platform}
        isImageLinkOnly={image !== undefined && !canShareImage}
        isSendBeside={targets.includes("send")}
      />
    </div>
  )
}
