import {
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Link } from "@tanstack/react-router"
import { ChevronDown, Loader2, Users } from "lucide-react"
import { cs } from "react-day-picker/locale"
import { useForm, useWatch } from "react-hook-form"
import { z } from "zod"

import { ROUTES } from "@/app/routes"
import { ActivityCombobox } from "@/components/CatalogCombobox/ActivityCombobox"
import { LocalityCombobox } from "@/components/CatalogCombobox/LocalityCombobox"
import {
  imageChangeOf,
  ImageField,
  initialImageValue,
  type ImageFieldValue,
} from "@/components/ImageField/ImageField"
import { LocationPicker } from "@/components/map/LocationPicker"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  useRevealFormErrors,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Textarea } from "@/components/ui/textarea"
import type { Catalog } from "@/lib/catalog/catalogSearch"
import { PRAHA_SLUG } from "@/lib/catalog/localityOptions"
import type { ImageChange } from "@/lib/image"
import { DAY_MS } from "@/lib/time"
import { cn } from "@/lib/utils"

import { distanceKm } from "@/features/events/api/addressSearch"
import {
  EVENT_ADDRESS_MAX_LENGTH,
  EVENT_DESCRIPTION_MAX_LENGTH,
  EVENT_LEVELS,
  EVENT_MAX_PARTICIPANTS,
  EVENT_MAX_PRICE_CZK,
  EVENT_TITLE_MAX_LENGTH,
  WHAT_TO_BRING_MAX_LENGTH,
  type EventInput,
} from "@/features/events/api/eventSchemas"
import { AddressCombobox } from "@/features/events/components/AddressCombobox"
import { useEventLocation } from "@/features/events/hooks/useEventLocation"
import { usePragueToday } from "@/features/events/hooks/usePragueToday"
import { CLOCK_TIME_ERROR, normalizeClockTime } from "@/features/events/lib/clockTime"
import { dateToDay, dayToDate } from "@/features/events/lib/dateRange"
import { nextDayEndHint } from "@/features/events/lib/endHint"
import { formatDay } from "@/features/events/lib/formatEvent"
import { offAppPlacesLeftHint } from "@/features/events/lib/offAppCount"
import { LEVEL_LABELS } from "@/features/events/lib/practicalInfo"
import { eventTimes, toPragueWallTime } from "@/features/events/lib/pragueTime"

/** How far ahead an event may start, as the API (`MAX_START_AHEAD_DAYS`, QA-A029). */
const MAX_START_AHEAD_MS = 730 * DAY_MS

const count = (name: string) =>
  z
    .string()
    .trim()
    .min(1, `Vyplň ${name}`)
    // −1 is a whole number: it gets „musí být aspoň 1“ below, not „Zadej celé číslo“ (QA-14)
    .regex(/^-?\d+$/, "Zadej celé číslo")
    .refine(
      (value) => Number(value) >= 1,
      `${name[0]!.toUpperCase()}${name.slice(1)} musí být aspoň 1`,
    )
    .refine((value) => Number(value) <= EVENT_MAX_PARTICIPANTS, `Nejvýš ${EVENT_MAX_PARTICIPANTS}`)

/** Keep raw text while editing; normalize both fields before comparing times
 * or converting to Prague instants, including a submit without a blur (#200). */
const clockTime = (requiredMessage?: string) =>
  z
    .string()
    .trim()
    .superRefine((value, context) => {
      if (!value) {
        if (requiredMessage) context.addIssue({ code: "custom", message: requiredMessage })
      } else if (normalizeClockTime(value) === null) {
        context.addIssue({ code: "custom", message: CLOCK_TIME_ERROR })
      }
    })
    .transform((value) => normalizeClockTime(value) ?? "")

/**
 * People going outside the app (#556): optional, empty is 0. A whole number from 0; whether
 * they fit the maximum the schema checks against the approved.
 */
const offAppCountField = z
  .string()
  .trim()
  .regex(/^(-?\d+)?$/, "Zadej celé číslo")
  .refine((value) => Number(value) >= 0, "Počet nemůže být záporný")
  .refine((value) => Number(value) <= EVENT_MAX_PARTICIPANTS, `Nejvýš ${EVENT_MAX_PARTICIPANTS}`)

/** The typed number of people off the app; empty is 0, null while it isn't a valid number. */
const offAppNumber = (value: string): number | null =>
  value.trim() === "" ? 0 : /^\d+$/.test(value.trim()) ? Number(value) : null

/** What the organizer can do when the people in don't fit a lower maximum (QA-A269). */
const MAX_FLOOR_NEXT_STEP = "Když se všichni nevejdou, napiš jim nebo někoho odeber ve správě akce."

/**
 * Why the maximum can't go lower (#41, #556), the API's words: the approved alone, or everyone
 * who goes with how many from the app and how many outside it.
 */

const maxFloorMessage = (approvedCount: number, offAppCount: number): string =>
  offAppCount === 0
    ? `Maximum nejde snížit pod počet přihlášených (${approvedCount})`
    : `Maximum nejde snížit pod počet lidí, kteří jdou (${approvedCount + offAppCount}: ${approvedCount} z aplikace a ${offAppCount} mimo ni)`

/**
 * `approvedCount`: when editing, the maximum can't go below the people already in (#41) – the
 * approved and the people off the app (#556); `initialOffAppCount` is the saved number of them.
 */
const buildSchema = (
  approvedCount: number,
  initialOffAppCount: number,
  isMembersOnlyLocked = false,
) =>
  z
    .object({
      title: z
        .string()
        .trim()
        .min(1, "Vyplň název akce")
        .max(EVENT_TITLE_MAX_LENGTH, `Název může mít nejvýš ${EVENT_TITLE_MAX_LENGTH} znaků`),
      activityId: z.string().min(1, "Vyber aktivitu"),
      localityId: z.string().min(1, "Vyber lokalitu"),
      place: z.object({ lat: z.number(), lng: z.number() }).nullable(),
      address: z
        .string()
        .trim()
        .min(1, "Vyplň adresu")
        .max(EVENT_ADDRESS_MAX_LENGTH, `Adresa může mít nejvýš ${EVENT_ADDRESS_MAX_LENGTH} znaků`),
      /** A Prague day, `YYYY-MM-DD`. */
      day: z.string().min(1, "Akce potřebuje datum"),
      /** A typed 24-hour time, normalized to `HH:mm`, Prague time. */
      start: clockTime("Vyplň začátek"),
      /** Optional; earlier than the start means the next day. */
      end: clockTime(),
      minParticipants: count("minimum"),
      /** Optional (PO 26. 11.): empty means no maximum. */
      maxParticipants: z.union([z.literal(""), count("maximum")]),
      /** #556: optional, empty is 0. */
      offAppCount: offAppCountField,
      approvalMode: z.enum(["open", "approval"]),
      /** #86: an e-mail for each sign-up; only for an open event. */
      emailOnJoin: z.boolean(),
      visibility: z.enum(["public", "members"]),
      description: z
        .string()
        .trim()
        .max(
          EVENT_DESCRIPTION_MAX_LENGTH,
          `Popis může mít nejvýš ${EVENT_DESCRIPTION_MAX_LENGTH} znaků`,
        ),
      /** The event's own image (#77); a refused file never gets here (`onRefuse`). */
      image: z.custom<ImageFieldValue>(),
      /** #543: not given, free, or a price per person in `price`. */
      priceKind: z.enum(["none", "free", "paid"]),
      price: z.string().trim(),
      level: z.enum(["none", ...EVENT_LEVELS]),
      whatToBring: z
        .string()
        .trim()
        .max(WHAT_TO_BRING_MAX_LENGTH, `Nejvýš ${WHAT_TO_BRING_MAX_LENGTH} znaků`),
    })
    .superRefine((values, context) => {
      if (values.priceKind !== "paid") return
      const message = !values.price
        ? "Vyplň cenu, nebo zvol „Zdarma“ či „Neuvádět“"
        : !/^\d+$/.test(values.price)
          ? "Zadej cenu celými korunami"
          : Number(values.price) < 1
            ? "Cena musí být aspoň 1 Kč, jinak zvol „Zdarma“"
            : Number(values.price) > EVENT_MAX_PRICE_CZK
              ? `Nejvýš ${EVENT_MAX_PRICE_CZK.toLocaleString("cs-CZ")} Kč`
              : null
      if (message) context.addIssue({ code: "custom", message, path: ["price"] })
    })
    .refine((values) => values.place !== null, {
      message: "Vyber místo na mapě",
      path: ["place"],
    })
    .refine(
      (values) =>
        !values.day ||
        normalizeClockTime(values.start) === null ||
        eventTimes(values.day, values.start, "").startsAt > new Date(),
      { message: "Termín musí být v budoucnosti", path: ["start"] },
    )
    // as the API (QA-A029): a hobby meet-up more than two years ahead is a typo
    .refine(
      (values) =>
        !values.day ||
        normalizeClockTime(values.start) === null ||
        eventTimes(values.day, values.start, "").startsAt.getTime() <=
          Date.now() + MAX_START_AHEAD_MS,
      { message: "Termín může být nejvýš 2 roky dopředu", path: ["day"] },
    )
    .refine(
      (values) =>
        !values.end ||
        normalizeClockTime(values.end) === null ||
        normalizeClockTime(values.start) === null ||
        values.end !== values.start,
      {
        message: "Konec musí být jiný než začátek",
        path: ["end"],
      },
    )
    .refine(
      (values) =>
        values.maxParticipants === "" ||
        Number(values.maxParticipants) >= Number(values.minParticipants),
      {
        message: "Maximum nesmí být menší než minimum",
        path: ["maxParticipants"],
      },
    )
    // #556: the approved and the people off the app together never above the maximum, the same
    // as the API (capacityChangeProblem): more people off the app than fit is the off-app
    // field's error, anything else (a lowered maximum) the maximum's
    // #354: a new members-only event is a Plus feature; said at the field, before the API's 402
    .superRefine((values, context) => {
      if (isMembersOnlyLocked && values.visibility === "members") {
        context.addIssue({
          code: "custom",
          path: ["visibility"],
          message: MEMBERS_ONLY_LOCKED,
        })
      }
    })
    .superRefine((values, context) => {
      if (!/^\d+$/.test(values.maxParticipants.trim())) return
      const max = Number(values.maxParticipants)
      if (max < Number(values.minParticipants)) return
      const offApp = offAppNumber(values.offAppCount) ?? initialOffAppCount
      if (max >= approvedCount + offApp) return
      if (offApp > initialOffAppCount && max >= approvedCount) {
        const room = max - approvedCount
        context.addIssue({
          code: "custom",
          path: ["offAppCount"],
          message:
            room === 0
              ? "Místa už zabrali přihlášení z aplikace, lidi mimo aplikaci přidat nejde"
              : `Mimo aplikaci můžeš zadat nejvýš ${room}, víc míst akce nemá`,
        })
        return
      }
      context.addIssue({
        code: "custom",
        path: ["maxParticipants"],
        // and what to do instead, as the API says it (QA-A269)
        message: `${maxFloorMessage(approvedCount, offApp)}. ${MAX_FLOOR_NEXT_STEP}`,
      })
    })

type FormValues = z.input<ReturnType<typeof buildSchema>>

/** What is typed in the form, as it is: switching „Pořádá“ carries it over (QA-11). */
export type EventFormValues = FormValues

type RadioCardOption<T extends string> = { value: T; title: string; hint: string }

/** Figma D-01: Radio card; „Bez schválení“ is the default (PO 19. 10.) */
const APPROVAL_OPTIONS: RadioCardOption<EventInput["approvalMode"]>[] = [
  {
    value: "open",
    title: "Bez schválení",
    hint: "Kdo se přihlásí, je rovnou na akci. Výchozí volba.",
  },
  {
    value: "approval",
    title: "Schvaluji přihlášky",
    hint: "Každou žádost schválíš nebo zamítneš v detailu akce.",
  },
]

const MEMBERS_ONLY_LOCKED = "Akce jen pro členy jde založit s tarifem Plus."

/** Figma D-01g: who sees a group's event (B-055); „Veřejná“ is the default. */
const VISIBILITY_OPTIONS: RadioCardOption<NonNullable<EventInput["visibility"]>>[] = [
  {
    value: "public",
    title: "Veřejná",
    hint: "Najde ji a přihlásí se kdokoli.",
  },
  {
    value: "members",
    title: "Jen pro členy skupiny",
    hint: "Uvidí ji a přihlásí se jen členové. V hledání, na mapě ani na úvodní stránce se neukáže.",
  },
]

const LOCKED_VISIBILITY_OPTIONS = VISIBILITY_OPTIONS.map((option) =>
  option.value === "members"
    ? { ...option, title: `${option.title} · Plus`, hint: `${option.hint} Jen s tarifem Plus.` }
    : option,
)

/** #543: the price as the form asks for it — not given, free, or an amount. */
const PRICE_OPTIONS = [
  { value: "none", label: "Neuvádět" },
  { value: "free", label: "Zdarma" },
  { value: "paid", label: "Za poplatek" },
] as const

const LEVEL_OPTIONS = [
  { value: "none", label: "Neuvádět" },
  ...EVENT_LEVELS.map((level) => ({ value: level, label: LEVEL_LABELS[level] })),
] as const

const priceKindOf = (priceCzk: number | null | undefined): FormValues["priceKind"] =>
  priceCzk === null || priceCzk === undefined ? "none" : priceCzk === 0 ? "free" : "paid"

/** `YYYY-MM-DDTHH:mm` Prague wall time of an ISO instant, as the day and the time. */
const splitWallTime = (iso: string | null | undefined): [string, string] => {
  if (!iso) return ["", ""]
  const [day = "", time = ""] = toPragueWallTime(new Date(iso)).split("T")
  return [day, time]
}

// Mobile keeps the field order of D-01 (name, activity, where, when…); on
// desktop the two columns of D-01d sit side by side: „Co a kdy“ | „Kde“.
// The columns are `contents` on mobile, so `order` places their fields.
const COLUMN = "contents md:flex md:flex-col md:gap-5"
const COLUMN_HEADING = "hidden type-card-heading md:block"

/** The e-mails the settings turned off, and where to turn them on (QA-A289). */
function RequestEmailsOffNote() {
  return (
    <>
      E-maily o žádostech a přihláškách máš vypnuté v{" "}
      <Link
        to={ROUTES.settings}
        className="underline underline-offset-4"
      >
        Nastavení
      </Link>
      .
    </>
  )
}

type EventFormProps = {
  catalog: Catalog
  /** Before the submit button: the topping offer of a new event (N15b); the route builds it. */
  offer?: ReactNode
  /**
   * `edit` (#41): the same form, but the activity and the way of joining stay
   * as they are (design decision for D-02), and the maximum can't go below
   * `approvedCount` plus the people off the app (#556).
   */
  mode?: "create" | "edit"
  approvedCount?: number
  /**
   * A group's event (B-055, Figma D-01g): „Pořádá“ names the group, the
   * activity is the group's and locked, and the admin picks who sees it.
   */
  group?: { id: string; name: string; recruitingPaused?: boolean }
  /**
   * The page shows „Pořádá: Já / skupina“ above the form (#438): the form's own „Pořádá“ row
   * would say it twice (review #439).
   */
  hasOrganizerChoice?: boolean
  /** Prefilled values, e.g. when editing (#41). */
  initialValues?: Partial<EventInput>
  /**
   * What was typed in the form before „Pořádá“ switched (QA-11): over the starting values,
   * already fitted to this organizer (`fitCarriedDraft`).
   */
  draft?: Partial<FormValues>
  /** Lets the page read what is typed, to carry it to the other organizer's form (QA-11). */
  draftRef?: RefObject<(() => FormValues) | null>
  /** Where the map starts before a locality is picked, e.g. a guess from the IP (QA-16, review #496). */
  initialMapCenter?: { lat: number; lng: number }
  /** The image the event already has (#77), when editing. */
  initialImageSrc?: string | null
  /**
   * „Žádosti a přátelé“ is off in the settings: the form doesn't promise e-mails that won't come
   * (QA-A289), and says where to turn them on.
   */
  hasRequestEmailsOff?: boolean
  /** What the page adds just above „Zveřejnit akci“, e.g. „Dát vědět lidem z minula“ (QA-A062). */
  beforeSubmit?: ReactNode
  /** A new members-only event needs Plus (#354): the option says so and leads to the plans. */
  isMembersOnlyLocked?: boolean
  /**
   * Under the option: the HobbyHub Plus dialog from the route (PO 7. 12.), so the form stays
   * filled in; it hides its own trigger once unlocked. Without it, locked, the link to /tarify.
   */
  membersOnlyPlus?: ReactNode
  isSubmitting: boolean
  errorMessage?: string | null
  /**
   * The last save's refused image (`imageError`), the rest saved: shown at the image field
   * until another is picked, not only in a toast (QA-A196). A new object for each save.
   */
  imageRefusal?: { imageError: string } | null
  /** Whether something typed isn't saved yet, for the page's useConfirmLeave (QA-A038). */
  onDirtyChange?: (isDirty: boolean) => void
  /** `image`: what to do with the event's own image after saving it (#77). */
  onSubmit: (input: EventInput, image: ImageChange) => void | Promise<void>
}

/**
 * Figma D-01, D-01d: a new event (B-022), D-01g, D-01gd a new event of a
 * group (B-055), and D-02, D-02d editing it (#41). The organizer is the
 * signed-in user.
 */
export function EventForm({
  catalog,
  mode = "create",
  approvedCount = 0,
  group,
  hasOrganizerChoice = false,
  initialValues,
  draft,
  draftRef,
  initialMapCenter,
  initialImageSrc,
  hasRequestEmailsOff = false,
  beforeSubmit,
  isMembersOnlyLocked = false,
  membersOnlyPlus,
  isSubmitting,
  errorMessage,
  imageRefusal,
  onDirtyChange,
  onSubmit,
  offer,
}: EventFormProps) {
  const placeLabelId = useId()
  const placeErrorId = useId()
  const approvalId = useId()
  const visibilityId = useId()
  const countLabelId = useId()
  const whatId = useId()
  const whereId = useId()
  const imageLabelId = useId()
  const practicalId = useId()
  const [isCalendarOpen, setIsCalendarOpen] = useState(false)
  const today = usePragueToday()
  const isEdit = mode === "edit"
  const isGroupCreate = !isEdit && group !== undefined
  // the e-mail for each sign-up is the organizer's (#86): an edit by another admin has none
  const canSetEmailOnJoin = !isEdit || initialValues?.emailOnJoin !== undefined
  const initialOffAppCount = initialValues?.offAppCount ?? 0
  const schema = useMemo(
    () => buildSchema(approvedCount, initialOffAppCount, isGroupCreate && isMembersOnlyLocked),
    [approvedCount, initialOffAppCount, isGroupCreate, isMembersOnlyLocked],
  )
  const [initialDay, initialStart] = splitWallTime(initialValues?.startsAt)
  const [, initialEnd] = splitWallTime(initialValues?.endsAt)
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    // useRevealFormErrors focuses instead, after scrolling its own way (#291)
    shouldFocusError: false,
    defaultValues: {
      title: initialValues?.title ?? "",
      activityId: initialValues?.activityId ?? "",
      localityId: initialValues?.localityId ?? "",
      place:
        initialValues?.lat !== undefined && initialValues.lng !== undefined
          ? { lat: initialValues.lat, lng: initialValues.lng }
          : null,
      address: initialValues?.address ?? "",
      day: initialDay,
      start: initialStart,
      end: initialEnd,
      minParticipants: initialValues?.minParticipants?.toString() ?? "",
      maxParticipants: initialValues?.maxParticipants?.toString() ?? "",
      // 0 stays empty: the placeholder says it
      offAppCount: initialValues?.offAppCount ? initialValues.offAppCount.toString() : "",
      approvalMode: initialValues?.approvalMode ?? "open",
      emailOnJoin: initialValues?.emailOnJoin ?? false,
      // a group that paused recruiting (#606) starts members-only; the admin may change it
      // without Plus a paused group's event starts public too: members-only is locked (#354)
      visibility:
        initialValues?.visibility ??
        (group?.recruitingPaused && !isMembersOnlyLocked ? "members" : "public"),
      priceKind: priceKindOf(initialValues?.priceCzk),
      price: initialValues?.priceCzk ? initialValues.priceCzk.toString() : "",
      level: initialValues?.level ?? "none",
      whatToBring: initialValues?.whatToBring ?? "",
      description: initialValues?.description ?? "",
      image: initialImageValue(initialImageSrc),
      ...draft,
    },
  })

  useEffect(() => {
    if (!draftRef) return
    draftRef.current = () => form.getValues()
    return () => {
      draftRef.current = null
    }
  }, [draftRef, form])

  // changed and not saved: what the page asks about before leaving (QA-A038). Not reset by a
  // submit, so a save that fails still keeps the question (QA-A492)
  const isDirty = form.formState.isDirty
  useEffect(() => {
    onDirtyChange?.(isDirty)
  }, [isDirty, onDirtyChange])

  const formRef = useRevealFormErrors(form, errorMessage)
  useEffect(() => {
    if (imageRefusal) {
      form.setError("image", { message: imageRefusal.imageError }, { shouldFocus: true })
    }
  }, [form, imageRefusal])
  // the page's request, or its own work before it (a copied photo's download, PO-11): one submit
  const isBusy = isSubmitting || form.formState.isSubmitting
  // a picked photo still being made ready: saving now would leave it out (review #704)
  const [isPreparingImage, setIsPreparingImage] = useState(false)

  const finishTime = (name: "start" | "end") => {
    const raw = form.getValues(name)
    const normalized = normalizeClockTime(raw)
    if (normalized !== null || !raw.trim()) {
      form.setValue(name, normalized ?? "", { shouldDirty: true })
    }
    // A changed start can resolve the equality error of an already touched end.
    const end = form.getFieldState("end")
    void form.trigger(name === "start" && (end.isTouched || end.invalid) ? ["start", "end"] : name)
  }

  const localityId = useWatch({ control: form.control, name: "localityId" })
  const place = useWatch({ control: form.control, name: "place" })
  const [watchedMax, watchedOffApp] = useWatch({
    control: form.control,
    name: ["maxParticipants", "offAppCount"],
  })
  // #556: what's left for sign-ups in the app once the people off the app are in
  const offAppPlacesLeft = offAppPlacesLeftHint(watchedMax, watchedOffApp, approvedCount)
  const [watchedDay, watchedStart, watchedEnd] = useWatch({
    control: form.control,
    name: ["day", "start", "end"],
  })
  const endHint = nextDayEndHint(watchedDay, watchedStart, watchedEnd)
  const priceKind = useWatch({ control: form.control, name: "priceKind" })
  // what the API tells the participants of (#177, #543): the time, the place, the price — the
  // locality alone too, the API takes it for a new place (`summarizeChange`)
  const { dirtyFields } = form.formState
  const isNewsForParticipants = (
    ["day", "start", "end", "address", "place", "localityId", "priceKind", "price"] as const
  ).some((name) => dirtyFields[name] === true || typeof dirtyFields[name] === "object")
  // a members-only event never shows in the lists a topping lifts (review #599)
  const visibility = useWatch({ control: form.control, name: "visibility" })
  const [didChangeLocality, setDidChangeLocality] = useState(false)
  const [isPickingLocality, setIsPickingLocality] = useState(false)
  const selectedLocality = catalog.localities.find((l) => l.id === localityId)
  const mapCenter = selectedLocality ??
    initialMapCenter ??
    // before a locality is picked: the biggest city, as the picker lists it first
    catalog.localities.find((l) => l.slug === PRAHA_SLUG) ??
    catalog.localities[0] ?? { lat: 50.0755, lng: 14.4378 }
  // The catalog has locality centers, so this is only a distance hint.
  const suggestedCenter =
    didChangeLocality && place && selectedLocality && distanceKm(place, selectedLocality) > 2
      ? selectedLocality
      : null

  const location = useEventLocation({
    localities: catalog.localities,
    initialAddress: draft?.address ?? initialValues?.address ?? "",
    getValues: () => form.getValues(),
    setAddress: (value) =>
      form.setValue("address", value, {
        shouldDirty: true,
        shouldValidate: form.formState.isSubmitted,
      }),
    setPlace: (value) =>
      form.setValue("place", value, {
        shouldDirty: true,
        shouldValidate: form.formState.isSubmitted,
      }),
    setLocality: (value) =>
      form.setValue("localityId", value, {
        shouldDirty: true,
        shouldValidate: form.formState.isSubmitted,
      }),
  })

  return (
    <Form {...form}>
      <form
        ref={formRef}
        noValidate
        onSubmit={form.handleSubmit((values) => {
          // entered as Prague time, whatever the device's time zone
          const { startsAt, endsAt } = eventTimes(values.day, values.start, values.end)
          const image = imageChangeOf(values.image, Boolean(initialImageSrc))
          return onSubmit(
            {
              title: values.title.trim(),
              description: values.description.trim() || null,
              activityId: values.activityId,
              localityId: values.localityId,
              lat: values.place!.lat,
              lng: values.place!.lng,
              address: values.address.trim(),
              startsAt: startsAt.toISOString(),
              endsAt: endsAt?.toISOString() ?? null,
              minParticipants: Number(values.minParticipants),
              // empty: no maximum; null also removes one when editing
              maxParticipants:
                values.maxParticipants === "" ? null : Number(values.maxParticipants),
              // #556: empty is nobody
              offAppCount: values.offAppCount === "" ? 0 : Number(values.offAppCount),
              approvalMode: values.approvalMode,
              // #543: null is „not given“ (and clears it when editing), never free
              priceCzk:
                values.priceKind === "free"
                  ? 0
                  : values.priceKind === "paid"
                    ? Number(values.price)
                    : null,
              level: values.level === "none" ? null : values.level,
              whatToBring: values.whatToBring.trim() || null,
              // an event with approval e-mails every request anyway (#177)
              ...(canSetEmailOnJoin
                ? { emailOnJoin: values.approvalMode === "open" && values.emailOnJoin }
                : {}),
              ...(isGroupCreate ? { groupId: group.id, visibility: values.visibility } : {}),
            },
            image,
          )
        })}
        className="flex flex-col gap-6"
      >
        {group && !hasOrganizerChoice ? (
          // Figma D-01g: „Pořádá“ — the group is the organizer shown at the event
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-tile-border bg-secondary text-secondary-foreground">
              <Users
                className="size-5"
                aria-hidden
              />
            </span>
            <p className="flex flex-col">
              <span className="text-xs text-muted-foreground">Pořádá</span>
              <span className="text-base">{group.name} (skupina)</span>
            </p>
          </div>
        ) : null}

        {errorMessage ? (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-col gap-6 md:grid md:grid-cols-2 md:items-start md:gap-12">
          <div
            role="group"
            aria-labelledby={whatId}
            className={COLUMN}
          >
            <h2
              id={whatId}
              className={COLUMN_HEADING}
            >
              Co a kdy
            </h2>

            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem className="order-1 md:order-none">
                  <FormLabel>Název akce *</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="např. Deskovky po práci v Karlíně"
                      autoComplete="off"
                      className="h-11"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="activityId"
              render={({ field }) => (
                <FormItem className="order-2 md:order-none">
                  <FormLabel>Aktivita *</FormLabel>
                  <FormControl>
                    <ActivityCombobox
                      categories={catalog.categories}
                      ref={field.ref}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      disabled={isEdit || group !== undefined}
                    />
                  </FormControl>
                  {isEdit || group ? (
                    <p className="text-sm text-muted-foreground">
                      {isEdit
                        ? "Aktivitu po založení změnit nejde."
                        : "Aktivita je podle skupiny a změnit nejde."}
                    </p>
                  ) : null}
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="day"
              render={({ field }) => (
                <FormItem className="order-6 md:order-none">
                  <FormLabel>Datum *</FormLabel>
                  <Popover
                    open={isCalendarOpen}
                    onOpenChange={setIsCalendarOpen}
                  >
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          ref={field.ref}
                          type="button"
                          variant="outline"
                          onBlur={field.onBlur}
                          className={cn(
                            "h-11 w-full justify-between bg-card px-3 text-base font-normal md:text-sm",
                            !field.value && "text-muted-foreground",
                          )}
                        >
                          {field.value ? formatDay(field.value) : "Vyber datum"}
                          <ChevronDown className="text-muted-foreground" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent
                      align="start"
                      className="w-auto"
                    >
                      <Calendar
                        mode="single"
                        locale={cs}
                        weekStartsOn={1}
                        showOutsideDays={false}
                        defaultMonth={dayToDate(field.value || today)}
                        disabled={{ before: dayToDate(today) }}
                        selected={field.value ? dayToDate(field.value) : undefined}
                        onSelect={(date) => {
                          field.onChange(date ? dateToDay(date) : "")
                          setIsCalendarOpen(false)
                        }}
                        className="p-0"
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="order-7 grid grid-cols-2 items-start gap-3 md:order-none">
              <FormField
                control={form.control}
                name="start"
                render={({ field }) => {
                  const normalized = normalizeClockTime(field.value)
                  return (
                    <FormItem>
                      <FormLabel>Začátek *</FormLabel>
                      <FormControl>
                        <Input
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          spellCheck={false}
                          placeholder="např. 9:00"
                          className="h-11"
                          {...field}
                          onBlur={() => {
                            field.onBlur()
                            finishTime("start")
                          }}
                        />
                      </FormControl>
                      <FormDescription>
                        Čas napiš jako 9:00 nebo 0900.
                        <span
                          role="status"
                          className="block"
                        >
                          {normalized && normalized < "05:00"
                            ? "Začátek je mezi půlnocí a pátou ráno. Zkontroluj, jestli je čas správný."
                            : ""}
                        </span>
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )
                }}
              />
              <FormField
                control={form.control}
                name="end"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Konec</FormLabel>
                    <FormControl>
                      <Input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="např. 18:30"
                        className="h-11"
                        {...field}
                        onBlur={() => {
                          field.onBlur()
                          finishTime("end")
                        }}
                      />
                    </FormControl>
                    <FormDescription>{endHint ?? "Nepovinné"}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div
              role="group"
              aria-labelledby={countLabelId}
              className="order-8 flex flex-col gap-2 md:order-none"
            >
              <p
                id={countLabelId}
                className="text-sm leading-none font-medium"
              >
                Počet účastníků *
              </p>
              <div className="grid grid-cols-2 items-start gap-3">
                <FormField
                  control={form.control}
                  name="minParticipants"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Minimum</FormLabel>
                      <FormControl>
                        <Input
                          // text, not number: „10-12“ or „15+“ stays what was typed and gets
                          // „Zadej celé číslo“, never silently „bez omezení“ or 0 (QA-A422, GOV.UK)
                          type="text"
                          inputMode="numeric"
                          placeholder="např. 4"
                          className="h-11"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="maxParticipants"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Maximum</FormLabel>
                      <FormControl>
                        <Input
                          // text, not number: „10-12“ or „15+“ stays what was typed and gets
                          // „Zadej celé číslo“, never silently „bez omezení“ or 0 (QA-A422, GOV.UK)
                          type="text"
                          inputMode="numeric"
                          placeholder="bez omezení"
                          className="h-11"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="offAppCount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Lidé mimo aplikaci</FormLabel>
                    {/* the same grid as the two fields above, so it is as wide as one of them */}
                    <div className="grid grid-cols-2 gap-3">
                      <FormControl>
                        <Input
                          // text, not number: „10-12“ or „15+“ stays what was typed and gets
                          // „Zadej celé číslo“, never silently „bez omezení“ or 0 (QA-A422, GOV.UK)
                          type="text"
                          inputMode="numeric"
                          placeholder="0"
                          className="h-11"
                          {...field}
                        />
                      </FormControl>
                    </div>
                    <FormDescription>
                      Kdo jde a nepřihlásí se tu, třeba po domluvě přímo s tebou. Počítají se do
                      minima i maxima, jména ani hodnocení nemají.
                      {offAppPlacesLeft ? ` ${offAppPlacesLeft}` : null}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <p className="text-sm text-muted-foreground">
                {/* the floor only where there is one: nobody in yet, the creation's words (QA-A107) */}
                {isEdit && approvedCount + (offAppNumber(watchedOffApp) ?? initialOffAppCount) > 0
                  ? `${maxFloorMessage(approvedCount, offAppNumber(watchedOffApp) ?? initialOffAppCount)}. Bez maxima se může přihlásit kdokoli.`
                  : "U akce se ukáže „Chybí ještě X“. Maximum je nepovinné: po jeho naplnění se přihlašování zavře, bez něj se může přihlásit kdokoli. Organizátor se do počtu počítá, jen když se na akci sám přihlásí."}
              </p>
            </div>

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem className="order-9 md:order-none">
                  <FormLabel>Popis</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="např. Hrajeme středně těžké hry, hry půjčíme."
                      className="min-h-24"
                      {...field}
                    />
                  </FormControl>
                  {/* price, level and what to bring have their own fields below (#543) */}
                  <FormDescription>Napiš, co tě na akci čeká a jak bude probíhat.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="approvalMode"
              render={({ field }) => (
                <FormItem className="order-10 md:order-none">
                  <FormLabel id={`${approvalId}-label`}>Způsob přihlašování *</FormLabel>
                  <FormControl>
                    <RadioCards
                      id={approvalId}
                      ref={field.ref}
                      options={APPROVAL_OPTIONS}
                      value={field.value}
                      onValueChange={field.onChange}
                      isDisabled={isEdit}
                    />
                  </FormControl>
                  {!canSetEmailOnJoin ? (
                    // QA-12: a fellow group admin's edit says whose it is, not nothing
                    <p className="text-sm text-muted-foreground">
                      E-maily o přihláškách a žádostech dostává jen organizátor akce.
                    </p>
                  ) : field.value === "open" ? (
                    // Figma D-01e, D-02e (#86): after the cards, not between them — a checkbox
                    // inside the radiogroup would break its arrow keys and its ARIA children
                    <FormField
                      control={form.control}
                      name="emailOnJoin"
                      render={({ field: emailField }) => (
                        <FormItem className="grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 pt-1 pl-4">
                          <FormControl>
                            <Checkbox
                              ref={emailField.ref}
                              name={emailField.name}
                              checked={emailField.value}
                              disabled={hasRequestEmailsOff}
                              onCheckedChange={(checked) => emailField.onChange(checked === true)}
                              onBlur={emailField.onBlur}
                            />
                          </FormControl>
                          <FormLabel className="block leading-normal">
                            Posílat mi e-mail ke každé přihlášce
                          </FormLabel>
                          <FormDescription className="col-start-2">
                            {hasRequestEmailsOff ? (
                              <RequestEmailsOffNote />
                            ) : (
                              "Upozornění v aplikaci dostaneš vždy."
                            )}
                          </FormDescription>
                        </FormItem>
                      )}
                    />
                  ) : (
                    // a request waits for the organizer, so it is e-mailed always
                    // (NotificationService: request-received); QA-12 says why there is no choice
                    <p className="text-sm text-muted-foreground">
                      {hasRequestEmailsOff ? (
                        <>
                          Každá žádost ti přijde do upozornění. <RequestEmailsOffNote />
                        </>
                      ) : (
                        "Každá žádost ti přijde do upozornění i e-mailem – čeká na tvé rozhodnutí, proto to vypnout nejde."
                      )}
                    </p>
                  )}
                  {isEdit ? (
                    <p className="text-sm text-muted-foreground">
                      Způsob přihlašování po založení změnit nejde.
                    </p>
                  ) : null}
                  <FormMessage />
                </FormItem>
              )}
            />

            {isGroupCreate ? (
              <FormField
                control={form.control}
                name="visibility"
                render={({ field }) => (
                  <FormItem className="order-11 md:order-none">
                    <FormLabel id={`${visibilityId}-label`}>Kdo akci uvidí *</FormLabel>
                    <FormControl>
                      <RadioCards
                        id={visibilityId}
                        ref={field.ref}
                        options={
                          isMembersOnlyLocked ? LOCKED_VISIBILITY_OPTIONS : VISIBILITY_OPTIONS
                        }
                        value={field.value}
                        onValueChange={field.onChange}
                      />
                    </FormControl>
                    <FormMessage />
                    {/* the route's dialog stays mounted while unlocked too: paying unlocks the
                        option under the open dialog; without it, locked, the link (#354) */}
                    {membersOnlyPlus ??
                      (isMembersOnlyLocked ? (
                        <Link
                          to={ROUTES.plans}
                          className="self-start text-sm font-medium underline underline-offset-4"
                        >
                          Co obsahuje Plus
                        </Link>
                      ) : null)}
                  </FormItem>
                )}
              />
            ) : null}

            <FormField
              control={form.control}
              name="image"
              render={({ field }) => (
                // Figma D-01: the last field of „Co a kdy“
                <FormItem className="order-12 md:order-none">
                  <FormLabel id={imageLabelId}>Plakát nebo fotka</FormLabel>
                  <FormControl>
                    <ImageField
                      ref={field.ref}
                      value={field.value}
                      onChange={(value) => {
                        field.onChange(value)
                        form.clearErrors("image")
                      }}
                      onRefuse={(message) => form.setError("image", { message })}
                      onPreparingChange={setIsPreparingImage}
                      addLabel="Přidat plakát nebo fotku"
                      labelId={imageLabelId}
                    />
                  </FormControl>
                  <FormDescription>
                    Nepovinné. JPEG, PNG nebo WebP, velký obrázek zmenšíme. Bez vlastního obrázku se
                    u akce ukáže fotka aktivity.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div
            role="group"
            aria-labelledby={whereId}
            className={COLUMN}
          >
            <h2
              id={whereId}
              className={COLUMN_HEADING}
            >
              Kde
            </h2>

            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem className="order-3 md:order-none">
                  <FormLabel>Adresa *</FormLabel>
                  <FormControl>
                    <AddressCombobox
                      placeholder="např. Herna Karlín, Křižíkova 52, Praha 8"
                      autoComplete="off"
                      className="h-11"
                      {...field}
                      onChange={(value) => {
                        location.typeAddress(value)
                      }}
                      near={place ?? mapCenter}
                      onPick={(suggestion) => {
                        setDidChangeLocality(false)
                        location.pickAddress(suggestion)
                      }}
                    />
                  </FormControl>
                  <FormDescription role="status">{location.notice}</FormDescription>
                  {location.pendingAddress ? (
                    <div
                      className="flex flex-col gap-2 border-l border-border pl-3"
                      role="group"
                      aria-label="Změna adresy podle špendlíku"
                    >
                      <p className="text-sm font-medium">Použít adresu podle špendlíku?</p>
                      <p className="text-sm text-muted-foreground">{location.pendingAddress}</p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={location.acceptAddress}
                        >
                          Použít adresu
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={location.keepAddress}
                        >
                          Ponechat moji
                        </Button>
                      </div>
                    </div>
                  ) : null}
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="place"
              render={({ field, fieldState }) => (
                <FormItem className="order-4 md:order-none">
                  {/* the map isn't a form control, so a heading names it, not a <label> */}
                  <p
                    id={placeLabelId}
                    className="text-sm leading-none font-medium"
                  >
                    Místo na mapě *
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Klepni do mapy tam, kde se sejdete. Nebo mapu posuň a umísti špendlík na křížek
                    uprostřed.
                  </p>
                  <LocationPicker
                    value={field.value}
                    onChange={(point, source) => {
                      setDidChangeLocality(false)
                      void location.pickPoint(point, source === "center")
                    }}
                    center={mapCenter}
                    labelledBy={placeLabelId}
                    isInvalid={Boolean(fieldState.error)}
                    describedBy={fieldState.error ? placeErrorId : undefined}
                    // D-01d: the map has the room of its own column on desktop
                    mapClassName="md:h-100"
                  />
                  {suggestedCenter ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <p
                        className="text-sm text-muted-foreground"
                        role="status"
                      >
                        Špendlík je dál od středu lokality {suggestedCenter.name}.
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setDidChangeLocality(false)
                          void location.pickPoint(suggestedCenter)
                        }}
                      >
                        Přesunout do středu lokality
                      </Button>
                    </div>
                  ) : null}
                  <FormMessage id={placeErrorId} />
                </FormItem>
              )}
            />

            {/* PO 26. 11. (#303): the address is entered once and the locality follows from it
                (and from the pin); picking it by hand is the way out when it can't be found —
                the field shows only then, or after „Změnit“ / „Vybrat ručně“ */}
            <FormField
              control={form.control}
              name="localityId"
              render={({ field }) =>
                selectedLocality && !isPickingLocality ? (
                  <FormItem className="order-5 md:order-none">
                    <p className="flex flex-wrap items-center gap-x-2 text-sm">
                      <span className="text-muted-foreground">Lokalita pro vyhledávání:</span>
                      <span className="font-semibold">{selectedLocality.name}</span>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-10 px-1"
                        aria-label={`Změnit lokalitu ${selectedLocality.name}`}
                        onClick={() => setIsPickingLocality(true)}
                      >
                        Změnit
                      </Button>
                    </p>
                    <FormDescription>
                      Doplní se, když vybereš adresu z návrhů nebo místo na mapě.
                    </FormDescription>
                  </FormItem>
                ) : !place && !isPickingLocality ? (
                  // no address or pin yet: one line, not a second field to fill in before the
                  // address (review #417, PO 26. 11.: „lokalitu brát automaticky z adresy“)
                  <FormItem className="order-5 md:order-none">
                    <p className="flex flex-wrap items-center gap-x-2 text-sm">
                      <span className="text-muted-foreground">
                        Lokalita pro vyhledávání se doplní podle adresy.
                      </span>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-10 px-1"
                        onClick={() => setIsPickingLocality(true)}
                      >
                        Vybrat ručně
                      </Button>
                    </p>
                    <FormMessage />
                  </FormItem>
                ) : (
                  <FormItem className="order-5 md:order-none">
                    <FormLabel>Lokalita *</FormLabel>
                    <FormControl>
                      <LocalityCombobox
                        localities={catalog.localities}
                        ref={field.ref}
                        value={field.value}
                        onChange={(value) => {
                          location.cancelLookup()
                          setDidChangeLocality(true)
                          field.onChange(value)
                        }}
                        onBlur={field.onBlur}
                      />
                    </FormControl>
                    <FormDescription>
                      Obec nebo městská část, podle které se dá akce najít. Doplní se sama podle
                      adresy, tady ji můžeš změnit.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )
              }
            />
          </div>

          {/* #543: optional, after both columns — on a phone after the last field */}
          <section
            aria-labelledby={practicalId}
            className="order-13 flex flex-col gap-5 md:order-none md:col-span-2 md:grid md:grid-cols-2 md:gap-x-12"
          >
            <div className="flex flex-col gap-1 md:col-span-2">
              <h2
                id={practicalId}
                className="type-card-heading"
              >
                Praktické údaje
              </h2>
              <p className="text-sm text-muted-foreground">
                Nepovinné. Pomůžou lidem rozhodnout se, jestli je akce pro ně.
              </p>
            </div>

            <div className="flex flex-col gap-5">
              <FormField
                control={form.control}
                name="priceKind"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel id={`${practicalId}-price-label`}>Cena</FormLabel>
                    <FormControl>
                      <InlineRadios
                        id={`${practicalId}-price`}
                        ref={field.ref}
                        options={PRICE_OPTIONS}
                        value={field.value}
                        onValueChange={(value) => {
                          field.onChange(value)
                          if (value !== "paid") form.clearErrors("price")
                        }}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              {priceKind === "paid" ? (
                <FormField
                  control={form.control}
                  name="price"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Kč na osobu *</FormLabel>
                      <FormControl>
                        <Input
                          inputMode="numeric"
                          placeholder="např. 120"
                          className="max-w-40"
                          {...field}
                        />
                      </FormControl>
                      <FormDescription>
                        Jen informace pro lidi, platí se mimo aplikaci.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : null}
              <FormField
                control={form.control}
                name="level"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel id={`${practicalId}-level-label`}>Úroveň</FormLabel>
                    <FormControl>
                      <InlineRadios
                        id={`${practicalId}-level`}
                        ref={field.ref}
                        options={LEVEL_OPTIONS}
                        value={field.value}
                        onValueChange={field.onChange}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="whatToBring"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Co s sebou</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="např. sálová obuv, pití"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    Krátce, nejvýš {WHAT_TO_BRING_MAX_LENGTH} znaků.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </section>
        </div>

        {/* N15b: in the left column's width on desktop, as Figma D-01d */}
        {offer && visibility !== "members" ? (
          <div className="md:max-w-[calc(50%-1.5rem)]">{offer}</div>
        ) : null}

        {/* a new time, place or price reaches those coming: said before the save (QA-A043, as
            Google Calendar asks before mailing the guests) */}
        {isEdit && approvedCount > 0 && isNewsForParticipants ? (
          <p
            role="status"
            className="text-sm text-muted-foreground"
          >
            Přihlášení ({approvedCount}) dostanou o změně upozornění.
          </p>
        ) : null}
        {beforeSubmit}
        <Button
          type="submit"
          size="lg"
          // D-01d: as wide as its label on desktop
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

type RadioCardsProps<T extends string> = {
  /** The `useId` of the field: its label is `${id}-label`, each card `${id}-${value}`. */
  id: string
  ref: Ref<HTMLDivElement>
  options: RadioCardOption<T>[]
  value: T
  onValueChange: (value: T) => void
  isDisabled?: boolean
}

/** Figma D-01: Radio card — a radio group whose options are cards with a hint. */
function RadioCards<T extends string>({
  id,
  ref,
  options,
  value,
  onValueChange,
  isDisabled,
}: RadioCardsProps<T>) {
  return (
    <RadioGroup
      // a <label for> can't name a radiogroup; this does
      aria-labelledby={`${id}-label`}
      ref={ref}
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      disabled={isDisabled}
      className="gap-2"
    >
      {options.map((option) => (
        <label
          key={option.value}
          htmlFor={`${id}-${option.value}`}
          className={cn(
            "flex items-start gap-3 rounded-lg border border-border bg-card px-4 py-3 transition-colors",
            isDisabled ? "cursor-not-allowed" : "cursor-pointer hover:bg-accent",
            value === option.value && "border-foreground",
          )}
        >
          <RadioGroupItem
            id={`${id}-${option.value}`}
            value={option.value}
          />
          <span className="flex flex-col">
            <span className="text-sm font-semibold">{option.title}</span>
            <span className="text-sm text-muted-foreground">{option.hint}</span>
          </span>
        </label>
      ))}
    </RadioGroup>
  )
}

type InlineRadiosProps<T extends string> = {
  /** Its label is `${id}-label`, each option `${id}-${value}`. */
  id: string
  ref: Ref<HTMLDivElement>
  options: readonly { value: T; label: string }[]
  value: T
  onValueChange: (value: T) => void
}

/** #543: a short single choice on one wrapping line; each option a 40 px target. */
function InlineRadios<T extends string>({
  id,
  ref,
  options,
  value,
  onValueChange,
}: InlineRadiosProps<T>) {
  return (
    <RadioGroup
      aria-labelledby={`${id}-label`}
      ref={ref}
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      className="flex flex-wrap gap-x-5 gap-y-0"
    >
      {options.map((option) => (
        <label
          key={option.value}
          htmlFor={`${id}-${option.value}`}
          className="flex min-h-10 cursor-pointer items-center gap-2 text-sm"
        >
          <RadioGroupItem
            id={`${id}-${option.value}`}
            value={option.value}
          />
          {option.label}
        </label>
      ))}
    </RadioGroup>
  )
}
