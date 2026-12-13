import type { ComponentProps } from "react"
import { useQuery } from "@tanstack/react-query"
import { Send } from "lucide-react"
import { toast } from "sonner"

import { BandButton } from "@/components/PageBand/BandButton"
import { ShareLinkButton } from "@/components/ShareLinkButton/ShareLinkButton"
import { Button } from "@/components/ui/button"

import { myInviteQueryOptions } from "@/features/invites/api/invitesQueryOptions"
import { inviteShareText } from "@/features/invites/lib/invite"

const LABEL = "Pozvi kamaráda"

/** On the page (N46, Můj profil › Přátelé): the dark main button, 40 px as its neighbours. */
function PageButton(props: ComponentProps<typeof Button>) {
  return (
    <Button
      size="lg"
      {...props}
    />
  )
}

/**
 * „Pozvi kamaráda“ on Můj profil (#554, PO 29. 11.: „viditelně v mém profilu jako jeden
 * z buttonů“). Since N46 on top of the tab Přátelé rather than in the band; that moves it away
 * from the PO's „neschovávat jen u lidí“, so it goes to the PO at the review (Verča 7. 12.).
 * The same sharing as the block under „Lidé, které znám“ — on a phone the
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
  isOnPage = false,
}: {
  viewerId: string
  /** My interests, for the share message („Hledám parťáky na volejbal…“). */
  interests: string[]
  /** On the page under „Lidé, které znám“ (N46): the dark main button, not the band's outline. */
  isOnPage?: boolean
}) {
  const invite = useQuery(myInviteQueryOptions(viewerId))
  const ButtonComponent = isOnPage ? PageButton : BandButton
  const variant = isOnPage ? "default" : "outline"
  if (!invite.data) {
    const isLoading = !invite.isError || invite.isFetching
    return (
      <ButtonComponent
        variant={variant}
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
      </ButtonComponent>
    )
  }
  const shared = {
    path: invite.data.url,
    title: "Pozvánka na HobbyHub",
    text: inviteShareText(interests),
    label: LABEL,
    variant,
    icon: Send,
    button: ButtonComponent,
  } as const
  return (
    <>
      <ShareLinkButton
        {...shared}
        shouldUseShareSheet
        className="md:hidden"
      />
      <ShareLinkButton
        {...shared}
        className="hidden md:inline-flex"
      />
    </>
  )
}
