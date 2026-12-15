import { useEffect, useState, type ReactNode } from "react"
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
import { Textarea } from "@/components/ui/textarea"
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

import { profileInputSchema, type ProfileInput } from "@/features/profile/api/profileSchemas"
import type { PhotoChange } from "@/features/profile/api/profileUpload"
import { useProfileSave } from "@/features/profile/hooks/useProfileSave"
import { DEFAULT_VISIBILITY } from "@/features/profile/lib/profileSave"

import { ProfilePhotoField } from "./ProfilePhotoField"
import { ProfileVisibilityFields } from "./ProfileVisibilityFields"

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
  // a picked photo still being made ready: saving now would leave it out (review #704)
  const [isPreparingPhoto, setPreparingPhoto] = useState(false)
  const schema = onboarding
    ? onboardingSchema(initial.nickname, onboarding.minimumInterests)
    : editSchema(initial)
  const form = useForm<ProfileInput>({
    resolver: zodResolver(schema),
    defaultValues: { ...DEFAULT_VISIBILITY, ...initial, ...draft?.settings },
  })
  const {
    photo,
    savedPhoto,
    errorMessage,
    photoError,
    isSaved,
    isSaving,
    save,
    skip,
    changePhoto,
  } = useProfileSave({
    form,
    onSave,
    onSkip: onboarding?.onSkip,
    initialPhoto: draft?.photo,
    photoKey,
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
  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={(event) => void form.handleSubmit(save)(event)}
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
              onChange={changePhoto}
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
            <ProfileVisibilityFields
              control={form.control}
              isDisabled={isBusy}
            />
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
