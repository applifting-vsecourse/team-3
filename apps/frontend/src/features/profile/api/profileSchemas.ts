import { z } from "zod"

import { localitySchema } from "@/lib/catalog/catalogSchemas"
import { personSchema } from "@/lib/person"
import { lastNameSchema, nameSchema, nicknameSchema } from "@/lib/validation/name"

/** As the database's VarChar(500) (B-013, #64). */
export const BIO_MAX_LENGTH = 500

/**
 * Who sees the photo, the bio and the visited events (B-014, #64). Nested:
 * everyone ⊃ friends (friends and organizers of events I apply to) ⊃
 * organizers ⊃ nobody (just me).
 */
export const PROFILE_VISIBILITIES = ["everyone", "friends", "organizers", "nobody"] as const
export const profileVisibilitySchema = z.enum(PROFILE_VISIBILITIES)
export type ProfileVisibility = z.infer<typeof profileVisibilitySchema>

export const profileSchema = z.object({
  id: z.string(),
  /** The full name (#346), the first name and surname */
  name: z.string(),
  firstName: z.string(),
  /** may be empty: an account from Google without one */
  lastName: z.string(),
  nickname: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  hasPassword: z.boolean(),
  bio: z.string().nullable(),
  // the uploaded photo (#64) at GET /api/images/:key; null = initials
  photoKey: z.string().nullable(),
  visibility: z.object({
    photo: profileVisibilitySchema,
    bio: profileVisibilitySchema,
    pastEvents: profileVisibilitySchema,
  }),
  homeLocality: localitySchema.nullable(),
  interests: z.array(z.object({ id: z.string(), name: z.string() })),
  /** „Ukazovat mě v Najdi parťáka“ (#84), on by default. */
  partnerDiscoverable: z.boolean(),
})
export type SelfProfile = z.infer<typeof profileSchema>
// #346: the first name and surname only on /profil/upravit; the wizard has the nickname alone
export const profileInputSchema = z.object({
  firstName: nameSchema.optional(),
  lastName: lastNameSchema.optional(),
  nickname: nicknameSchema,
  bio: z
    .string()
    .max(BIO_MAX_LENGTH, `Napiš o sobě nejvýš ${BIO_MAX_LENGTH} znaků.`)
    .nullable()
    .optional(),
  photoVisibility: profileVisibilitySchema.optional(),
  bioVisibility: profileVisibilitySchema.optional(),
  pastEventsVisibility: profileVisibilitySchema.optional(),
  homeLocalityId: z.string().nullable(),
  interestIds: z.array(z.string()).max(50, "Vyber nejvýš 50 zájmů."),
})
export type ProfileInput = z.infer<typeof profileInputSchema>
const ratingSchema = z.object({
  id: z.string(),
  stars: z.number().int().min(1).max(5),
  comment: z.string().nullable(),
  createdAt: z.coerce.date(),
  event: z.object({ id: z.string(), title: z.string() }),
  // #346: who rated me, the full name only when they are close to me; null for a deleted or
  // blocked account, whose profile is 404 (QA-A135)
  author: personSchema.nullable(),
  // a deleted account is „Smazaný uživatel“, a blocked one only its role (review #697)
  isAuthorDeleted: z.boolean().default(false),
})
export type ProfileRating = z.infer<typeof ratingSchema>
const summarySchema = z.object({
  average: z.number().nullable(),
  count: z.number().int().nonnegative(),
})
export type RatingSummary = z.infer<typeof summarySchema>
// The latest few ratings only; the summaries count all of them (#178). My events are in Moje (#367).
export const profileOverviewSchema = z.object({
  participantRatings: z.array(ratingSchema),
  organizerRatings: z.array(ratingSchema),
  participantSummary: summarySchema,
  organizerSummary: summarySchema,
})
export type ProfileOverviewData = z.infer<typeof profileOverviewSchema>
