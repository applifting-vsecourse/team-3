import { useQuery } from "@tanstack/react-query"
import { Send } from "lucide-react"
import { toast } from "sonner"

import { BandButton } from "@/components/PageBand/BandButton"
import { ShareLinkButton } from "@/components/ShareLinkButton/ShareLinkButton"

import { myInviteQueryOptions } from "@/features/invites/api/invitesQueryOptions"
import { inviteShareText } from "@/features/invites/lib/invite"

const LABEL = "Pozvi kamaráda"
// BandButton's outline on the dark band, for ShareLinkButton, which renders the kit's Button
const ON_BAND = "h-11 border-on-hero px-5 text-base font-semibold"

/**
 * „Pozvi kamaráda“ in the band of Můj profil (#554, PO 29. 11.: „viditelně v mém profilu jako
 * jeden z buttonů“): the same sharing as the block under „Lidé, které znám“ — on a phone the
 * share sheet with `inviteShareText`, on desktop a copy of the link with a toast (Strava sends
 * its invites through the phone's messaging apps too, #554). The block keeps the link itself,
 * how many joined and „Vytvořit nový odkaz“.
 *
 * Until my link is there the button waits, disabled; when it failed to load, a tap tries again
 * and says so if it fails once more, so the button never does nothing.
 */
export function InviteFriendButton({
  viewerId,
  interests,
}: {
  viewerId: string
  /** My interests, for the share message („Hledám parťáky na volejbal…“). */
  interests: string[]
}) {
  const invite = useQuery(myInviteQueryOptions(viewerId))
  if (!invite.data) {
    const isLoading = !invite.isError || invite.isFetching
    return (
      <BandButton
        variant="outline"
        disabled={isLoading}
        aria-busy={isLoading || undefined}
        onClick={() =>
          void invite.refetch().then((result) => {
            if (result.isError) {
              toast.error("Odkaz s pozvánkou se nepodařilo načíst. Zkus to znovu.")
            }
          })
        }
      >
        <Send aria-hidden />
        {LABEL}
      </BandButton>
    )
  }
  const shared = {
    path: invite.data.url,
    title: "Pozvánka na HobbyHub",
    text: inviteShareText(interests),
    label: LABEL,
    variant: "outline",
    icon: Send,
  } as const
  return (
    <>
      <ShareLinkButton
        {...shared}
        shouldUseShareSheet
        className={`${ON_BAND} md:hidden`}
      />
      <ShareLinkButton
        {...shared}
        className={`${ON_BAND} hidden md:inline-flex`}
      />
    </>
  )
}
