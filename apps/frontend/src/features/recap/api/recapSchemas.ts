import { z } from "zod"

import { personSchema } from "@/lib/person"

const activitySchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  category: z.object({ slug: z.string(), icon: z.string() }),
})
export type RecapActivity = z.infer<typeof activitySchema>

const numbersSchema = z.object({
  events: z.number(),
  hours: z.number().nullable(),
  activities: z.number(),
})
export type RecapNumbers = z.infer<typeof numbersSchema>

const tipSchema = z.object({
  id: z.string(),
  title: z.string(),
  startsAt: z.coerce.date(),
  activity: activitySchema,
  localityName: z.string(),
  distanceKm: z.number().nullable(),
})
export type RecapTip = z.infer<typeof tipSchema>

const nextSchema = tipSchema.extend({
  approvalMode: z.enum(["open", "approval"]),
  missingToMin: z.number(),
  friends: z.array(personSchema),
})
export type RecapNext = z.infer<typeof nextSchema>

const personas = [
  "organizer",
  "couch",
  "starter",
  "partner",
  "explorer",
  "team",
  "early",
  "night",
  "weekend",
  "regular",
] as const
export type RecapPersona = (typeof personas)[number]

const activityCountSchema = z.object({ activity: activitySchema, count: z.number() })
export type RecapActivityCount = z.infer<typeof activityCountSchema>

/** GET /api/recaps/:period: my own ended month („2026-11“) or year („2026“). */
export const recapSchema = z.object({
  period: z.string(),
  kind: z.enum(["month", "year"]),
  persona: z.enum(personas),
  isNewcomer: z.boolean(),
  numbers: numbersSchema,
  /** At most 4, the first is the main one. */
  activities: z.array(activityCountSchema),
  firstTimes: z.array(activitySchema),
  crew: z.object({
    friends: z.array(z.object({ person: personSchema, together: z.number() })),
    others: z.number(),
    newPeople: z.number(),
  }),
  topPlace: z
    .object({ id: z.string(), slug: z.string(), name: z.string(), count: z.number() })
    .nullable(),
  travelledKm: z.number().nullable(),
  missed: z.object({
    count: z.number(),
    events: z.array(tipSchema.extend({ people: z.number() })),
  }),
  next: z.array(nextSchema),
  organizing: z
    .object({
      organized: z.number(),
      held: z.number(),
      people: z.number(),
      unfilled: z.number(),
      toppable: z.number(),
    })
    .nullable(),
  previous: numbersSchema.nullable(),
  hasPrevious: z.boolean(),
  /** A month: the days I was somewhere. */
  days: z.array(z.number()).nullable(),
  byMonth: z.array(z.number()).nullable(),
  plan: z.enum(["free", "plus"]),
})
export type Recap = z.infer<typeof recapSchema>

/** GET /api/recaps: what I can open, the latest first. */
export const recapPeriodsSchema = z.object({
  months: z.array(z.string()),
  years: z.array(z.string()),
})
