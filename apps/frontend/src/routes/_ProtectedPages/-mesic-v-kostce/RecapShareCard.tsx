import { useQuery } from "@tanstack/react-query"
import { Download, Link2, Share2 } from "lucide-react"

import { absoluteLink } from "@/components/ShareLinkButton/ShareLinkButton"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

import { copyLink, downloadBlob, shareToStory } from "@/features/events/lib/shareActions"
import { myInviteQueryOptions } from "@/features/invites/api/invitesQueryOptions"
import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { recapImageAlt, recapImageText } from "@/features/recap/lib/recapImageText"

import { useRecapImage } from "./useRecapImage"

/**
 * The picture for a story, always free: it is how people hear of HobbyHub. My invite goes with
 * it as a link, so whoever comes through it can become a friend.
 */
export function RecapShareCard({ recap, viewerId }: { recap: Recap; viewerId: string }) {
  const image = useRecapImage(recap)
  const invite = useQuery(myInviteQueryOptions(viewerId))
  const inviteUrl = invite.data ? absoluteLink(invite.data.url) : null
  return (
    <RecapCard
      visual={
        image ? (
          <img
            src={image.url}
            alt={recapImageAlt(recapImageText(recap))}
            width={1080}
            height={1920}
            className="h-[min(20rem,40dvh)] w-auto rounded-xl border border-hero-pattern"
          />
        ) : image === undefined ? (
          <Skeleton className="aspect-9/16 h-[min(20rem,40dvh)] rounded-xl bg-hero-pattern" />
        ) : null
      }
      title="Pochlub se"
      line={
        image === null
          ? "Obrázek se tady nepodařilo vytvořit. Pošli aspoň pozvánku."
          : "Na obrázku nejsou žádná jména. K příběhu přidej odkaz s pozvánkou."
      }
      actions={
        <>
          {image ? (
            <>
              <Button
                size="lg"
                className="h-11"
                onClick={() => void shareToStory(image.file)}
              >
                <Share2 aria-hidden />
                Sdílet
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="h-11"
                onClick={() => downloadBlob(image.file, image.file.name)}
              >
                <Download aria-hidden />
                Stáhnout
              </Button>
            </>
          ) : null}
          {inviteUrl ? (
            <Button
              size="lg"
              variant={image === null ? "default" : "outline"}
              className="h-11"
              onClick={() => void copyLink(inviteUrl)}
            >
              <Link2 aria-hidden />
              Zkopírovat pozvánku
            </Button>
          ) : null}
        </>
      }
    />
  )
}
