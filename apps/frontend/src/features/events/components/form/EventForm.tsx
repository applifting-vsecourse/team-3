import { useState, type ReactNode, type RefObject } from "react"
import { Loader2 } from "lucide-react"
import { useWatch } from "react-hook-form"

import { imageChangeOf } from "@/components/ImageField/ImageField"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Form } from "@/components/ui/form"
import type { Catalog } from "@/lib/catalog/catalogSearch"
import type { ImageChange } from "@/lib/image"

import type { EventInput } from "@/features/events/api/eventSchemas"
import { useEventForm } from "@/features/events/hooks/useEventForm"
import type { EventFormValues } from "@/features/events/lib/eventFormSchema"
import { eventInputOf, isNewsForParticipants } from "@/features/events/lib/eventFormValues"

import { GroupOrganizer } from "./GroupOrganizer"
import { PracticalInfoSection } from "./PracticalInfoSection"
import { WhatAndWhenColumn } from "./WhatAndWhenColumn"
import { WhereColumn } from "./WhereColumn"

type EventFormProps = {
  catalog: Catalog
  /** Before the submit button: the topping offer of a new event; the route builds it. */
  offer?: ReactNode
  /**
   * `edit`: the same form, but the activity and the way of joining stay as they are, and the
   * maximum can't go below `approvedCount` plus the people off the app.
   */
  mode?: "create" | "edit"
  approvedCount?: number
  /**
   * A group's event: „Pořádá“ names the group, the activity is the group's and locked, and the
   * admin picks who sees it.
   */
  group?: { id: string; name: string; recruitingPaused?: boolean }
  /** The page shows „Pořádá: Já / skupina“ above the form: the form's own row would say it twice. */
  hasOrganizerChoice?: boolean
  /** Prefilled values, e.g. when editing. */
  initialValues?: Partial<EventInput>
  /**
   * What was typed in the form before „Pořádá“ switched: over the starting values, already
   * fitted to this organizer (`fitCarriedDraft`).
   */
  draft?: Partial<EventFormValues>
  /** Lets the page read what is typed, to carry it to the other organizer's form. */
  draftRef?: RefObject<(() => EventFormValues) | null>
  /** Where the map starts before a locality is picked, e.g. a guess from the IP. */
  initialMapCenter?: { lat: number; lng: number }
  /** The image the event already has, when editing. */
  initialImageSrc?: string | null
  /**
   * „Žádosti a přátelé“ is off in the settings: the form doesn't promise e-mails that won't
   * come, and says where to turn them on.
   */
  hasRequestEmailsOff?: boolean
  /** What the page adds just above „Zveřejnit akci“, e.g. „Dát vědět lidem z minula“. */
  beforeSubmit?: ReactNode
  /** The free members-only events are used up, a new one needs Plus: the option says so. */
  isMembersOnlyLocked?: boolean
  /** Without Plus: how many free members-only events are left, shown whichever option is picked. */
  membersOnlyNote?: string
  /**
   * Under the option: the HobbyHub Plus dialog from the route, so the form stays filled in; it
   * hides its own trigger once unlocked. Without it, locked, the link to /tarify.
   */
  membersOnlyPlus?: ReactNode
  isSubmitting: boolean
  errorMessage?: string | null
  /**
   * The last save's refused image (`imageError`), the rest saved: shown at the image field
   * until another is picked, not only in a toast. A new object for each save.
   */
  imageRefusal?: { imageError: string } | null
  /** Whether something typed isn't saved yet, for the page's useConfirmLeave. */
  onDirtyChange?: (isDirty: boolean) => void
  /** `image`: what to do with the event's own image after saving it. */
  onSubmit: (input: EventInput, image: ImageChange) => void | Promise<void>
}

/** A new event, of one's own or of a group, and editing it. The organizer is the signed-in user. */
export function EventForm(props: EventFormProps) {
  const { mode = "create", approvedCount = 0, group, initialValues } = props
  const { isMembersOnlyLocked = false, hasRequestEmailsOff = false } = props
  const isEdit = mode === "edit"
  const isGroupCreate = !isEdit && group !== undefined
  // the e-mail for each sign-up is the organizer's: an edit by another admin has none
  const canSetEmailOnJoin = !isEdit || initialValues?.emailOnJoin !== undefined
  const { form, formRef, initialOffAppCount } = useEventForm({
    approvedCount,
    initialValues,
    draft: props.draft,
    draftRef: props.draftRef,
    initialImageSrc: props.initialImageSrc,
    errorMessage: props.errorMessage,
    imageRefusal: props.imageRefusal,
    onDirtyChange: props.onDirtyChange,
    isMembersOnlyLocked: isGroupCreate && isMembersOnlyLocked,
    isMembersOnlyAtStart: Boolean(group?.recruitingPaused) && !isMembersOnlyLocked,
  })
  // the page's request, or its own work before it (a copied photo's download): one submit
  const isBusy = props.isSubmitting || form.formState.isSubmitting
  const [isPreparingImage, setIsPreparingImage] = useState(false)
  // a members-only event never shows in the lists a topping lifts
  const visibility = useWatch({ control: form.control, name: "visibility" })
  const hasNews = isEdit && approvedCount > 0 && isNewsForParticipants(form.formState.dirtyFields)

  const submit = form.handleSubmit((values) =>
    props.onSubmit(
      eventInputOf(values, { canSetEmailOnJoin, groupId: isGroupCreate ? group.id : undefined }),
      imageChangeOf(values.image, Boolean(props.initialImageSrc)),
    ),
  )

  return (
    <Form {...form}>
      <form
        ref={formRef}
        noValidate
        onSubmit={submit}
        className="flex flex-col gap-6"
      >
        {group && !props.hasOrganizerChoice ? <GroupOrganizer name={group.name} /> : null}
        {props.errorMessage ? (
          <Alert variant="destructive">
            <AlertDescription>{props.errorMessage}</AlertDescription>
          </Alert>
        ) : null}
        <div className="flex flex-col gap-6 md:grid md:grid-cols-2 md:items-start md:gap-12">
          <WhatAndWhenColumn
            categories={props.catalog.categories}
            isEdit={isEdit}
            isGroup={group !== undefined}
            isGroupCreate={isGroupCreate}
            approvedCount={approvedCount}
            initialOffAppCount={initialOffAppCount}
            canSetEmailOnJoin={canSetEmailOnJoin}
            hasRequestEmailsOff={hasRequestEmailsOff}
            isMembersOnlyLocked={isMembersOnlyLocked}
            membersOnlyNote={props.membersOnlyNote}
            membersOnlyPlus={props.membersOnlyPlus}
            onPreparingImageChange={setIsPreparingImage}
          />
          <WhereColumn
            localities={props.catalog.localities}
            initialAddress={props.draft?.address ?? initialValues?.address ?? ""}
            initialMapCenter={props.initialMapCenter}
          />
          <PracticalInfoSection />
        </div>
        {/* in the left column's width on desktop */}
        {props.offer && visibility !== "members" ? (
          <div className="md:max-w-[calc(50%-1.5rem)]">{props.offer}</div>
        ) : null}
        {/* a new time, place or price reaches those coming: said before the save, as Google
            Calendar asks before mailing the guests */}
        {hasNews ? (
          <p
            role="status"
            className="text-sm text-muted-foreground"
          >
            Přihlášení ({approvedCount}) dostanou o změně upozornění.
          </p>
        ) : null}
        {props.beforeSubmit}
        <Button
          type="submit"
          size="lg"
          // as wide as its label on desktop
          className="h-11 w-full md:w-auto md:self-start"
          disabled={isBusy || isPreparingImage}
        >
          {isBusy ? <Loader2 className="size-4 animate-spin" /> : null}
          {isEdit ? "Uložit změny" : "Zveřejnit akci"}
        </Button>
      </form>
    </Form>
  )
}
