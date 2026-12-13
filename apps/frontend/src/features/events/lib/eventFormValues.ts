import type { ImageFieldValue } from "@/components/ImageField/ImageField"

import type { EventInput } from "@/features/events/api/eventSchemas"
import {
  maxFloorMessage,
  offAppNumber,
  type EventFormValues,
} from "@/features/events/lib/eventFormSchema"
import { eventTimes, toPragueWallTime } from "@/features/events/lib/pragueTime"

const priceKindOf = (priceCzk: number | null | undefined): EventFormValues["priceKind"] =>
  priceCzk === null || priceCzk === undefined ? "none" : priceCzk === 0 ? "free" : "paid"

/** `YYYY-MM-DDTHH:mm` Prague wall time of an ISO instant, as the day and the time. */
const splitWallTime = (iso: string | null | undefined): [string, string] => {
  if (!iso) return ["", ""]
  const [day = "", time = ""] = toPragueWallTime(new Date(iso)).split("T")
  return [day, time]
}

type DefaultsSource = {
  initialValues?: Partial<EventInput>
  /** What was typed before „Pořádá“ switched: over the starting values. */
  draft?: Partial<EventFormValues>
  image: ImageFieldValue
  /** A group that paused recruiting starts members-only, unless that needs Plus. */
  isMembersOnlyAtStart: boolean
}

/** The form's starting values: the event being edited, or empty, and a carried draft over them. */
export function eventFormDefaults({
  initialValues,
  draft,
  image,
  isMembersOnlyAtStart,
}: DefaultsSource): EventFormValues {
  const [day, start] = splitWallTime(initialValues?.startsAt)
  const [, end] = splitWallTime(initialValues?.endsAt)
  return {
    title: initialValues?.title ?? "",
    activityId: initialValues?.activityId ?? "",
    localityId: initialValues?.localityId ?? "",
    place:
      initialValues?.lat !== undefined && initialValues.lng !== undefined
        ? { lat: initialValues.lat, lng: initialValues.lng }
        : null,
    address: initialValues?.address ?? "",
    day,
    start,
    end,
    minParticipants: initialValues?.minParticipants?.toString() ?? "",
    maxParticipants: initialValues?.maxParticipants?.toString() ?? "",
    // 0 stays empty: the placeholder says it
    offAppCount: initialValues?.offAppCount ? initialValues.offAppCount.toString() : "",
    approvalMode: initialValues?.approvalMode ?? "open",
    emailOnJoin: initialValues?.emailOnJoin ?? false,
    visibility: initialValues?.visibility ?? (isMembersOnlyAtStart ? "members" : "public"),
    priceKind: priceKindOf(initialValues?.priceCzk),
    price: initialValues?.priceCzk ? initialValues.priceCzk.toString() : "",
    level: initialValues?.level ?? "none",
    whatToBring: initialValues?.whatToBring ?? "",
    description: initialValues?.description ?? "",
    image,
    ...draft,
  }
}

type InputOptions = {
  /** The e-mail for each sign-up is the organizer's: another admin's edit leaves it out. */
  canSetEmailOnJoin: boolean
  /** Only a new group event: the group and who sees it. */
  groupId?: string
}

/** What a valid form sends to the API. */
export function eventInputOf(
  values: EventFormValues,
  { canSetEmailOnJoin, groupId }: InputOptions,
): EventInput {
  // entered as Prague time, whatever the device's time zone
  const { startsAt, endsAt } = eventTimes(values.day, values.start, values.end)
  return {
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
    maxParticipants: values.maxParticipants === "" ? null : Number(values.maxParticipants),
    offAppCount: values.offAppCount === "" ? 0 : Number(values.offAppCount),
    approvalMode: values.approvalMode,
    // null is „not given“ (and clears it when editing), never free
    priceCzk:
      values.priceKind === "free" ? 0 : values.priceKind === "paid" ? Number(values.price) : null,
    level: values.level === "none" ? null : values.level,
    whatToBring: values.whatToBring.trim() || null,
    // an event with approval e-mails every request anyway
    ...(canSetEmailOnJoin
      ? { emailOnJoin: values.approvalMode === "open" && values.emailOnJoin }
      : {}),
    ...(groupId !== undefined ? { groupId, visibility: values.visibility } : {}),
  }
}

/**
 * The fields whose change the API tells the participants of (`summarizeChange`): the time, the
 * place, the price, and the locality alone too, the API takes it for a new place.
 */
const NEWS_FIELDS = [
  "day",
  "start",
  "end",
  "address",
  "place",
  "localityId",
  "priceKind",
  "price",
] as const

/** Whether saving tells the participants about a change; `dirtyFields` as react-hook-form has it. */
export const isNewsForParticipants = (dirtyFields: Partial<Record<string, unknown>>): boolean =>
  NEWS_FIELDS.some((name) => dirtyFields[name] === true || typeof dirtyFields[name] === "object")

/**
 * The note under „Počet účastníků“: the floor only where there is one, an edit with somebody in,
 * otherwise what the numbers do.
 */
export function participantCountNote(
  isEdit: boolean,
  approvedCount: number,
  typedOffApp: string,
  initialOffAppCount: number,
): string {
  const offApp = offAppNumber(typedOffApp) ?? initialOffAppCount
  return isEdit && approvedCount + offApp > 0
    ? `${maxFloorMessage(approvedCount, offApp)}. Bez maxima se může přihlásit kdokoli.`
    : "U akce se ukáže „Chybí ještě X“. Maximum je nepovinné: po jeho naplnění se přihlašování zavře, bez něj se může přihlásit kdokoli. Organizátor se do počtu počítá, jen když se na akci sám přihlásí."
}
