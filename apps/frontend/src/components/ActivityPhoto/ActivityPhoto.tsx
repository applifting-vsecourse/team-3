import type { ReactNode } from "react"
import { Maximize2 } from "lucide-react"

import { activityPhoto } from "@/assets/activity-photos"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"

type ActivityPhotoProps = {
  /** The activity's slug: one photo per activity from the library (DESIGN.md › Event card). */
  slug: string
  /** An image in its place, e.g. the organizer's own one of an event (#77). */
  photo?: { src: string; srcSet?: string }
  /** Over the photo, e.g. the event's date tile. */
  children?: ReactNode
  /**
   * The organizer's own image can be a poster with the programme on it (QA-A194): with a name
   * („Obrázek akce Volejbal“) it opens whole, uncropped, from „Celý obrázek“.
   */
  fullLabel?: string
}

/**
 * The activity's photo at the top of a detail (Figma A-05, A-05d, A-08, A-08d): edge to edge
 * under the bar on a phone, in the content column on desktop, with the cards' colour grade
 * (saturation −14 %, contrast +10 %). Without a photo for the activity, nothing — a big empty
 * box would only fill space. Decoration: the title says what it shows.
 */
export function ActivityPhoto({ slug, photo: own, children, fullLabel }: ActivityPhotoProps) {
  const photo = own ?? activityPhoto(slug)
  if (!photo) return null
  const canOpen = own !== undefined && fullLabel !== undefined
  return (
    <div
      // the library's photo is decoration; an own image opens whole, so it isn't hidden
      aria-hidden={canOpen ? undefined : true}
      data-slot="activity-photo"
      className="relative h-55 w-full shrink-0 overflow-hidden md:h-85 md:rounded-2xl"
    >
      <img
        src={photo.src}
        srcSet={photo.srcSet}
        sizes="(min-width: 48rem) 760px, 100vw"
        alt=""
        // at the top of the page
        loading="eager"
        decoding="async"
        className="size-full object-cover contrast-110 saturate-86"
      />
      {children}
      {canOpen ? (
        <Dialog>
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="absolute right-4 bottom-4"
            >
              <Maximize2 aria-hidden />
              Celý obrázek
            </Button>
          </DialogTrigger>
          <DialogContent
            shape="free"
            className="sm:max-w-3xl"
          >
            <DialogTitle>{fullLabel}</DialogTitle>
            <img
              src={own.src}
              alt={fullLabel}
              className="max-h-[75dvh] w-full rounded-md object-contain"
            />
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  )
}
