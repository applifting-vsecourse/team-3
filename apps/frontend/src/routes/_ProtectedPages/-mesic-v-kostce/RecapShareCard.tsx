import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Download, Link2, Share2 } from "lucide-react"

import { LogoMark } from "@/components/Logo/Logo"
import { absoluteLink } from "@/components/ShareLinkButton/ShareLinkButton"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

import {
  canShareFiles,
  copyLink,
  downloadBlob,
  shareToStory,
} from "@/features/events/lib/shareActions"
import { myInviteQueryOptions } from "@/features/invites/api/invitesQueryOptions"
import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { recapImageAlt, recapImageText } from "@/features/recap/lib/recapImageText"

import { useRecapImage } from "./useRecapImage"

const PICTURE =
  "h-[min(27rem,50dvh)] md:h-[clamp(8rem,calc(100dvh-25rem),24rem)] [@media(orientation:portrait)_and_(max-height:42rem)]:h-[36dvh] rounded-2xl low-wide:h-[70dvh]"

/**
 * The picture for a story, always free: it is how people hear of HobbyHub. My invite goes with
 * it as a link, so whoever comes through it can become a friend.
 */
export function RecapShareCard({ recap, viewerId }: { recap: Recap; viewerId: string }) {
  const [attempt, setAttempt] = useState(0)
  const image = useRecapImage(recap, attempt)
  const invite = useQuery(myInviteQueryOptions(viewerId))
  const inviteUrl = invite.data ? absoluteLink(invite.data.url) : null
  const hasNothing = image === null && inviteUrl === null && !invite.isPending
  const retry = () => {
    setAttempt((count) => count + 1)
    void invite.refetch()
  }
  // without the phone's share sheet „Sdílet“ would only download, so it says so
  const canShare = image ? canShareFiles(image.file) : false
  return (
    <RecapCard
      isCompactOnShortScreens
      visual={
        image ? (
          <img
            src={image.url}
            alt={recapImageAlt(recapImageText(recap))}
            width={1080}
            height={1920}
            className={cn(PICTURE, "w-auto")}
          />
        ) : image === undefined ? (
          <Skeleton className={cn(PICTURE, "aspect-9/16 bg-tile-border")} />
        ) : (
          <LogoMark className="size-[min(16rem,34dvh)]" />
        )
      }
      title="Pochlub se"
      line={
        image === null
          ? inviteUrl
            ? "Obrázek se tady nepodařilo vytvořit. Pošli aspoň pozvánku."
            : "Obrázek se tady nepodařilo vytvořit."
          : "Na obrázku nejsou žádná jména ani místa."
      }
      actions={
        <>
          {image && canShare ? (
            <Button
              size="lg"
              className="h-12 text-base"
              onClick={() => void shareToStory(image.file)}
            >
              <Share2 aria-hidden />
              Sdílet
            </Button>
          ) : null}
          {image ? (
            <Button
              size="lg"
              variant={canShare ? "outline" : "default"}
              className="h-12 text-base"
              onClick={() => downloadBlob(image.file, image.file.name)}
            >
              <Download aria-hidden />
              {canShare ? "Stáhnout" : "Stáhnout obrázek"}
            </Button>
          ) : null}
          {inviteUrl ? (
            <Button
              size="lg"
              variant={image === null ? "default" : "ghost"}
              className="h-12 text-base"
              onClick={() => void copyLink(inviteUrl)}
            >
              <Link2 aria-hidden />
              Zkopírovat pozvánku
            </Button>
          ) : null}
          {hasNothing ? (
            <Button
              size="lg"
              className="h-12 text-base"
              onClick={retry}
            >
              Zkusit znovu
            </Button>
          ) : null}
        </>
      }
    />
  )
}
