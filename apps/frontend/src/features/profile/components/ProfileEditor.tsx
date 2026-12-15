import { useEffect, useId, useRef, useState, type ReactNode } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { X } from "lucide-react"
import { useForm, useWatch } from "react-hook-form"
import { z } from "zod"

import { ActivityCombobox } from "@/components/CatalogCombobox/ActivityCombobox"
import { LocalityCombobox } from "@/components/CatalogCombobox/LocalityCombobox"
import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { apiErrorCode } from "@/lib/api-client"
import type { Activity, ActivityCategory, Locality } from "@/lib/catalog/catalogSchemas"
import { cn } from "@/lib/utils"
import { BIO_MAX_LENGTH } from "@/lib/validation/limits"
import {
  NAME_MAX_LENGTH,
  nameProblem,
  NICKNAME_DESCRIPTION,
  NICKNAME_MAX_LENGTH,
  nicknameProblem,
} from "@/lib/validation/name"

import {
  PROFILE_VISIBILITIES,
  profileInputSchema,
  type ProfileInput,
  type ProfileVisibility,
} from "@/features/profile/api/profileSchemas"
import type { PhotoChange } from "@/features/profile/api/profileUpload"

import { ProfilePhotoField } from "./ProfilePhotoField"

const FIELD_OF_ERROR: Partial<Record<string, keyof ProfileInput>> = {
  // #346: the API says which, the first name or the surname
  INVALID_NAME: "firstName",
  INVALID_LAST_NAME: "lastName",
  INVALID_NICKNAME: "nickname",
  UNKNOWN_LOCALITY: "homeLocalityId",
  // a new home at most three times a day (#84)
  HOME_LOCALITY_CHANGE_LIMIT: "homeLocalityId",
  UNKNOWN_ACTIVITY: "interestIds",
}

/** What the interest picker gets: the catalog, what is picked and how to (un)pick one. */
export type InterestChoice = {
  categories: ActivityCategory[]
  selected: string[]
  /** While the profile saves. */
  isDisabled: boolean
  onToggle: (activity: Activity) => void
}

/** As many as the API takes (profileInputSchema). */
const MAX_INTERESTS = 50

/** Who sees it (B-014, #64); the circles are nested, the widest first. */
export const VISIBILITY_LABEL: Record<ProfileVisibility, string> = {
  everyone: "Všichni",
  friends: "Přátelé a organizátoři",
  organizers: "Jen organizátoři",
  nobody: "Jen já",
}
const VISIBILITY_FIELDS = [
  { name: "photoVisibility", label: "Fotka" },
  { name: "bioVisibility", label: "O mně" },
  { name: "pastEventsVisibility", label: "Navštívené akce" },
] as const
/** What a profile shows until its owner chooses (the database's defaults). */
export const DEFAULT_VISIBILITY = {
  photoVisibility: "everyone",
  bioVisibility: "everyone",
  pastEventsVisibility: "friends",
} as const satisfies Partial<ProfileInput>

export type ProfileDraft = { settings: Partial<ProfileInput>; photo?: PhotoChange }

export type BioEditor = {
  bio: string
  name: string
  activityNames: string[]
  localityName?: string
  isDisabled: boolean
  apply: (bio: string) => void
}

export type ProfileEditorProps = {
  initial: ProfileInput
  draft?: ProfileDraft
  photoKey?: string | null
  categories: ActivityCategory[]
  localities: Locality[]
  knownInterests?: { id: string; name: string }[]
  /** The onboarding's picker by category in place of the search (PO 26. 11.); /profil/upravit puts it in. */
  interestChoice?: (choice: InterestChoice) => ReactNode
  onSave: (
    settings: ProfileInput,
    photo?: PhotoChange,
  ) => Promise<{ settings: ProfileInput; photoKey?: string | null } | void>
  /**
   * /profil/upravit on desktop (Figma B-06d, N53): who I am on the left, what others see on the
   * right, so the form doesn't leave half the page empty; the wizard's dialog stays one column.
   */
  hasColumns?: boolean
  /** Whether something isn't saved yet (a field or a picked photo), for useConfirmLeave (QA-A038). */
  onDirtyChange?: (isDirty: boolean) => void
  onboarding?: {
    minimumInterests: number
    onBack: (draft: ProfileDraft) => void
    onSkip: () => Promise<void>
    renderBioSuggestion: (editor: BioEditor) => ReactNode
  }
}

/**
 * #346: /profil/upravit checks the first name and surname only once changed, as the wizard does
 * the nickname: an account from before with a one-word name (or from Google) has no surname and
 * still saves its bio or interests. A changed one has to be filled in and pass the name rule.
 */
function editSchema(initial: Pick<ProfileInput, "firstName" | "lastName">) {
  return profileInputSchema
    .extend({ firstName: z.string().optional(), lastName: z.string().optional() })
    .superRefine((values, context) => {
      for (const part of ["firstName", "lastName"] as const) {
        const value = values[part]
        if (value === undefined || value === initial[part]) continue
        const problem = value.trim()
          ? nameProblem(value, part)
          : part === "firstName"
            ? "Vyplň jméno"
            : "Vyplň příjmení"
        if (problem) context.addIssue({ code: "custom", path: [part], message: problem })
      }
    })
}

function onboardingSchema(initialNickname: string, minimumInterests: number) {
  // the nickname from sign-up or Google is checked only once changed (#346)
  return profileInputSchema.extend({ nickname: z.string() }).superRefine((values, context) => {
    const nicknameError =
      values.nickname !== initialNickname ? nicknameProblem(values.nickname) : null
    if (nicknameError) {
      context.addIssue({ code: "custom", path: ["nickname"], message: nicknameError })
    }
    if (!values.homeLocalityId) {
      context.addIssue({
        code: "custom",
        path: ["homeLocalityId"],
        message: "Vyber domovskou lokalitu ze seznamu.",
      })
    }
    if (values.interestIds.length < minimumInterests) {
      context.addIssue({
        code: "custom",
        path: ["interestIds"],
        message:
          minimumInterests === 1
            ? "Vyber alespoň jeden zájem."
            : `Vyber alespoň ${minimumInterests} zájmy.`,
      })
    }
  })
}

function collectDraft(base: ProfileInput, values: ProfileInput, photo?: PhotoChange): ProfileDraft {
  const settings: Partial<ProfileInput> = Object.fromEntries(
    Object.entries(values).filter(
      ([key, value]) => JSON.stringify(base[key as keyof ProfileInput]) !== JSON.stringify(value),
    ),
  )
  return { settings, photo }
}

export function ProfileEditor({
  initial,
  draft,
  photoKey,
  categories,
  localities,
  knownInterests = [],
  interestChoice,
  onSave,
  hasColumns = false,
  onDirtyChange,
  onboarding,
}: ProfileEditorProps) {
  const [photo, setPhoto] = useState(draft?.photo)
  const [savedPhoto, setSavedPhoto] = useState(photoKey)
  const [errorMessage, setErrorMessage] = useState<string>()
  const [photoError, setPhotoError] = useState<string>()
  const [isSaved, setSaved] = useState(false)
  const [isSaving, setSaving] = useState(false)
  // a picked photo still being made ready: saving now would leave it out (review #704)
  const [isPreparingPhoto, setPreparingPhoto] = useState(false)
  const isPending = useRef(false)
  const visibilityId = useId()
  const schema = onboarding
    ? onboardingSchema(initial.nickname, onboarding.minimumInterests)
    : editSchema(initial)
  const form = useForm<ProfileInput>({
    resolver: zodResolver(schema),
    defaultValues: { ...DEFAULT_VISIBILITY, ...initial, ...draft?.settings },
  })
  const values = useWatch({ control: form.control })
  // a changed field or a newly picked photo, not saved yet (QA-A038)
  const isDirty = form.formState.isDirty || photo !== undefined
  useEffect(() => {
    onDirtyChange?.(isDirty)
  }, [isDirty, onDirtyChange])
  const isBusy = form.formState.isSubmitting || isSaving
  const allActivities = categories.flatMap(({ activities }) => activities)
  const interestName = (id: string) =>
    allActivities.find((activity) => activity.id === id)?.name ??
    knownInterests.find((activity) => activity.id === id)?.name
  async function saveProfile({
    bio,
    photoVisibility,
    bioVisibility,
    pastEventsVisibility,
    firstName,
    lastName,
    ...settings
  }: ProfileInput) {
    if (isPending.current) return
    isPending.current = true
    setSaving(true)
    setErrorMessage(undefined)
    setPhotoError(undefined)
    setSaved(false)
    try {
      // Only what changed: an untouched field keeps what the server has.
      const changed = (name: keyof ProfileInput) => form.getFieldState(name).isDirty
      const next = await onSave(
        {
          ...settings,
          // #346: the first name and surname only when changed (a one-word name keeps no surname)
          ...(changed("firstName") ? { firstName } : {}),
          ...(changed("lastName") ? { lastName } : {}),
          ...(onboarding || changed("bio") ? { bio } : {}),
          // the onboarding always says who sees what: a choice brought back after „Zpět“ is the
          // form's starting value, not a change, and would be dropped (QA-A359)
          ...(onboarding || changed("photoVisibility") ? { photoVisibility } : {}),
          ...(onboarding || changed("bioVisibility") ? { bioVisibility } : {}),
          ...(onboarding || changed("pastEventsVisibility") ? { pastEventsVisibility } : {}),
        },
        photo,
      )
      if (next) {
        form.reset({ ...DEFAULT_VISIBILITY, ...next.settings })
        setSavedPhoto(next.photoKey)
        setPhoto(undefined)
        setSaved(true)
      }
    } catch (error) {
      const code = apiErrorCode(error)
      const message = error instanceof Error ? error.message : "Profil se nepodařilo uložit."
      const field = code ? FIELD_OF_ERROR[code] : undefined
      if (field) form.setError(field, { message }, { shouldFocus: true })
      else if (code === "INVALID_PHOTO") {
        setPhotoError(message)
        // nothing was saved: said at the button too, the photo field may be far above (QA-A195)
        setErrorMessage(`Profil se neuložil, fotku nejde použít. ${message}`)
      } else setErrorMessage(message)
    } finally {
      isPending.current = false
      setSaving(false)
    }
  }

  async function skip() {
    if (!onboarding || isPending.current) return
    isPending.current = true
    setSaving(true)
    setErrorMessage(undefined)
    try {
      await onboarding.onSkip()
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Předvolby se nepodařilo uložit.")
    } finally {
      isPending.current = false
      setSaving(false)
    }
  }

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={(event) => void form.handleSubmit(saveProfile)(event)}
        className="space-y-6"
      >
        <fieldset
          disabled={isBusy}
          className={cn(
            "min-w-0 space-y-5",
            hasColumns && "md:grid md:grid-cols-2 md:space-y-0 md:gap-x-16 md:gap-y-8",
          )}
        >
          {/* who I am */}
          <div className="min-w-0 space-y-5">
            <ProfilePhotoField
              name={values.nickname ?? initial.nickname}
              photoKey={savedPhoto}
              value={photo}
              isDisabled={isBusy}
              error={photoError}
              onChange={(value) => {
                setPhoto(value)
                setSaved(false)
                setPhotoError(undefined)
              }}
              onPreparingChange={setPreparingPhoto}
            />
            {/* #346: the wizard offers the nickname alone, the first name and surname are here */}
            {onboarding ? null : (
              <>
                <FormField
                  control={form.control}
                  name="firstName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Jméno</FormLabel>
                      <FormControl>
                        <Input
                          autoComplete="given-name"
                          maxLength={NAME_MAX_LENGTH}
                          className="h-11"
                          {...field}
                          value={field.value ?? ""}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="lastName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Příjmení</FormLabel>
                      <FormControl>
                        <Input
                          autoComplete="family-name"
                          maxLength={NAME_MAX_LENGTH}
                          className="h-11"
                          {...field}
                          value={field.value ?? ""}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            )}
            <FormField
              control={form.control}
              name="nickname"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Přezdívka</FormLabel>
                  <FormControl>
                    <Input
                      autoComplete="nickname"
                      maxLength={NICKNAME_MAX_LENGTH}
                      className="h-11"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>{NICKNAME_DESCRIPTION}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="bio"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>O mně</FormLabel>
                  <FormDescription>
                    Pár vět pro partu, nejvýš {BIO_MAX_LENGTH} znaků.
                  </FormDescription>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder="Třeba co tě baví a na jakou akci chceš vyrazit."
                      value={field.value ?? ""}
                      maxLength={BIO_MAX_LENGTH}
                      rows={4}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {onboarding?.renderBioSuggestion({
              bio: values.bio ?? "",
              name: values.nickname?.trim() ?? initial.nickname,
              activityNames: (values.interestIds ?? []).flatMap((id) => interestName(id) ?? []),
              localityName: localities.find(({ id }) => id === values.homeLocalityId)?.name,
              isDisabled: isBusy,
              apply: (bio) =>
                form.setValue("bio", bio, { shouldDirty: true, shouldValidate: true }),
            })}
          </div>
          {/* what the others see of it */}
          <div className="min-w-0 space-y-5">
            <fieldset
              aria-describedby={`${visibilityId}-hint`}
              className="min-w-0 space-y-3"
            >
              <legend className="text-sm font-semibold">Kdo co uvidí</legend>
              <p
                id={`${visibilityId}-hint`}
                className="text-xs text-muted-foreground"
              >
                Organizátoři jsou ti, na jejichž akce se hlásíš. Přezdívku a zájmy vidí všichni.
              </p>
              {VISIBILITY_FIELDS.map(({ name, label }) => (
                <FormField
                  key={name}
                  control={form.control}
                  name={name}
                  render={({ field }) => (
                    <FormItem className="grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-3">
                      <FormLabel className="font-normal">{label}</FormLabel>
                      <Select
                        value={field.value ?? DEFAULT_VISIBILITY[name]}
                        disabled={isBusy}
                        onValueChange={field.onChange}
                      >
                        <FormControl>
                          <SelectTrigger
                            ref={field.ref}
                            onBlur={field.onBlur}
                            className="h-11 w-full rounded-lg"
                          >
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className="rounded-lg border-card-border">
                          {PROFILE_VISIBILITIES.map((visibility) => (
                            <SelectItem
                              key={visibility}
                              value={visibility}
                            >
                              {VISIBILITY_LABEL[visibility]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              ))}
            </fieldset>
            <FormField
              control={form.control}
              name="homeLocalityId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Domovská lokalita</FormLabel>
                  <FormControl>
                    <LocalityCombobox
                      localities={localities}
                      value={field.value ?? ""}
                      disabled={isBusy}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      ref={field.ref}
                    />
                  </FormControl>
                  {field.value && !onboarding ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="justify-self-start"
                      onClick={() => field.onChange(null)}
                    >
                      Vymazat lokalitu
                    </Button>
                  ) : null}
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          {/* the interests' picker by category is as tall as both columns: across the page,
              so its tiles use the width and nothing stays empty beside it (DESIGN.md › Layout) */}
          <div className={cn("min-w-0 space-y-5", hasColumns && "md:col-span-2")}>
            <FormField
              control={form.control}
              name="interestIds"
              render={({ field }) => (
                <FormItem>
                  {interestChoice ? (
                    // the picker is no single control, so a heading names it, not a <label>
                    <p className="text-sm leading-none font-medium">Zájmy</p>
                  ) : (
                    <>
                      <FormLabel>Zájmy</FormLabel>
                      <FormControl>
                        <ActivityCombobox
                          categories={categories}
                          value=""
                          disabled={isBusy || field.value.length >= MAX_INTERESTS}
                          onChange={(id) => {
                            if (!field.value.includes(id)) field.onChange([...field.value, id])
                          }}
                        />
                      </FormControl>
                    </>
                  )}
                  {field.value.length ? (
                    <ul
                      className="flex flex-wrap gap-2"
                      aria-label="Vybrané zájmy"
                    >
                      {field.value.map((id) => {
                        const name = interestName(id) ?? "Aktivita"
                        return (
                          <li key={id}>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              aria-label={`Odebrat zájem ${name}`}
                              onClick={() =>
                                field.onChange(field.value.filter((current) => current !== id))
                              }
                            >
                              {name}
                              <X
                                aria-hidden
                                className="size-4"
                              />
                            </Button>
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Vyber aktivity, které tě zajímají.
                    </p>
                  )}
                  {/* a pick over the limit does nothing, so say why — here by the picked ones, not under
                    a picker several screens long (review #419) */}
                  {field.value.length >= MAX_INTERESTS ? (
                    <p
                      role="status"
                      className="text-sm text-muted-foreground"
                    >
                      Víc než {MAX_INTERESTS} zájmů vybrat nejde. Některý odeber a pak přidej jiný.
                    </p>
                  ) : null}
                  {/* PO 26. 11.: the same choice by category and activity as in the onboarding;
                    locked while saving, so no pick is lost when the saved profile comes back */}
                  {interestChoice?.({
                    categories,
                    selected: field.value,
                    isDisabled: isBusy,
                    onToggle: (activity) =>
                      field.onChange(
                        field.value.includes(activity.id)
                          ? field.value.filter((current) => current !== activity.id)
                          : field.value.length < MAX_INTERESTS
                            ? [...field.value, activity.id]
                            : field.value,
                      ),
                  })}
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </fieldset>
        {/* under both columns, after the interests across the full width (Figma B-06d) */}
        <div className="space-y-6">
          {errorMessage ? (
            <p
              role="alert"
              className="text-sm text-destructive"
            >
              {errorMessage}
            </p>
          ) : null}
          {isSaved && !form.formState.isDirty ? (
            <p
              role="status"
              className="text-sm"
            >
              Profil je uložený.
            </p>
          ) : null}
          <div
            className={cn(
              "flex flex-wrap items-center gap-2",
              // sticky to the dialog's own bottom edge, past the scroll area's padding (py-5,
              // sm:py-7): at bottom-0 it stopped above it and the fields showed below the bar
              onboarding &&
                "sticky -bottom-5 z-10 -mx-1 border-t border-card-border bg-background px-1 pt-3 pb-8 sm:-bottom-7 sm:pb-10",
            )}
          >
            {onboarding ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  disabled={isBusy}
                  onClick={() =>
                    onboarding.onBack(
                      collectDraft({ ...DEFAULT_VISIBILITY, ...initial }, form.getValues(), photo),
                    )
                  }
                >
                  Zpět
                </Button>
                <Button
                  type="button"
                  variant="link"
                  className="min-h-11 sm:ml-auto"
                  disabled={isBusy}
                  onClick={() => void skip()}
                >
                  Teď ne
                </Button>
              </>
            ) : null}
            <Button
              type="submit"
              className="min-h-11"
              disabled={isBusy || isPreparingPhoto}
            >
              {isBusy ? "Ukládám…" : onboarding ? "Uložit a ukázat akce" : "Uložit změny"}
            </Button>
          </div>
        </div>
      </form>
    </Form>
  )
}
