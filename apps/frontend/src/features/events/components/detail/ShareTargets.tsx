import { useId } from "react"
import {
  CircleFadingPlus,
  Download,
  Ellipsis,
  Link,
  Mail,
  MessageCircle,
  MessageSquareText,
  MessagesSquare,
  Send,
  ThumbsUp,
} from "lucide-react"

import type { ShareImage } from "@/features/events/hooks/useShareImages"
import {
  copyLink,
  downloadBlob,
  openAppOrWeb,
  shareImageWithLink,
  shareLink,
  shareTargets,
  shareToStory,
  type SharePlatform,
  type ShareTargetId,
} from "@/features/events/lib/shareActions"

import type { ShareTarget } from "./ShareRoundAction"
import { ShareRoundAction } from "./ShareRoundAction"

export type ShareContent = {
  title: string
  /** The message sent with the link: „Volejbal na Pankráci – pá 23. 10. · 17:30, … Přidáš se?“ */
  message: string
  url: string
  /** Undefined while they are drawn; empty where the browser can't draw them. */
  images: ShareImage[] | undefined
}

type ShareTargetsProps = Omit<ShareContent, "images"> & {
  targets: ShareTargetId[]
  image: ShareImage | undefined
  platform: SharePlatform
  /** The system's sheet can't take the file: the apps below send the link, not the picture. */
  isImageLinkOnly: boolean
  /** „Poslat s obrázkem“ beside app links that send text only. */
  isSendBeside: boolean
}

/** „Sdílet do“: Strava's grid of round targets, four in a row. */
export function ShareTargets({
  targets,
  image,
  title,
  message,
  url,
  platform,
  isImageLinkOnly,
  isSendBeside,
}: ShareTargetsProps) {
  const headingId = useId()
  const target = (id: ShareTargetId): ShareTarget | null => {
    switch (id) {
      case "send":
        return image
          ? {
              icon: Send,
              label: "Poslat s obrázkem",
              onClick: () =>
                void shareImageWithLink({ file: image.file, title, text: message, url }),
            }
          : null
      case "story":
        return image
          ? {
              icon: CircleFadingPlus,
              label: "Do příběhu",
              onClick: () => void shareToStory(image.file),
            }
          : null
      case "whatsApp":
        return {
          icon: MessageCircle,
          label: "WhatsApp",
          href:
            platform === "mobile"
              ? shareTargets.whatsApp(message, url)
              : shareTargets.whatsAppWeb(message, url),
        }
      case "messenger":
        return {
          icon: MessagesSquare,
          label: "Messenger",
          onClick: () => openAppOrWeb(shareTargets.messenger(url), shareTargets.facebook(url)),
        }
      case "sms":
        return { icon: MessageSquareText, label: "Zprávy", href: shareTargets.sms(message, url) }
      case "facebook":
        return { icon: ThumbsUp, label: "Facebook", href: shareTargets.facebook(url) }
      case "copy":
        return { icon: Link, label: "Kopírovat odkaz", onClick: () => void copyLink(url) }
      case "download":
        return image
          ? {
              icon: Download,
              label: "Stáhnout obrázek",
              onClick: () => downloadBlob(image.file, image.file.name),
            }
          : null
      case "more":
        return {
          icon: Ellipsis,
          label: "Další",
          onClick: () => void shareLink({ title, text: message, url }),
        }
      case "email":
        return { icon: Mail, label: "E-mail", href: shareTargets.email(title, message, url) }
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3"
    >
      <h3
        id={headingId}
        className="text-sm font-semibold"
      >
        Sdílet do
      </h3>
      <ul className="grid grid-cols-4 gap-x-1 gap-y-3">
        {targets.map((id) => {
          const item = target(id)
          return item ? (
            <li
              key={id}
              className="flex justify-center"
            >
              <ShareRoundAction {...item} />
            </li>
          ) : null
        })}
      </ul>
      {isImageLinkOnly ? (
        <p className="text-caption text-muted-foreground">
          Tenhle prohlížeč neumí poslat obrázek přímo. Aplikace výše pošlou odkaz s textem, obrázek
          si stáhni a přilož.
        </p>
      ) : isSendBeside ? (
        <p className="text-caption text-muted-foreground">
          {platform === "mobile"
            ? "WhatsApp, Messenger, Zprávy a Facebook pošlou jen odkaz s textem."
            : "WhatsApp, Facebook a e-mail pošlou jen odkaz s textem."}{" "}
          Obrázek pošleš přes „Poslat s obrázkem“.
        </p>
      ) : null}
    </section>
  )
}
