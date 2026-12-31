import type { Recap } from "@/features/recap/api/recapSchemas"

const florbal = {
  id: "a1",
  slug: "florbal",
  name: "Florbal",
  category: { slug: "tymove-sporty", icon: "ball" },
}

/** A recap for tests: three events of florbal in November with one friend; `changes` say the rest. */
export const aRecap = (changes: Partial<Recap> = {}): Recap => ({
  period: "2026-11",
  kind: "month",
  persona: "team",
  isNewcomer: false,
  numbers: { events: 3, hours: 5, activities: 1 },
  activities: [{ activity: florbal, count: 3 }],
  firstTimes: [],
  crew: {
    friends: [{ person: { id: "u2", nickname: "Petr", fullName: "Petr Novák" }, together: 2 }],
    others: 4,
    newPeople: 2,
  },
  topPlace: { id: "l1", slug: "praha-8", name: "Praha 8", count: 2 },
  travelledKm: 12,
  missed: { count: 0, events: [] },
  next: [
    {
      id: "e1",
      title: "Florbal v Karlíně",
      startsAt: new Date("2026-12-10T17:00:00Z"),
      activity: florbal,
      localityName: "Praha 8",
      distanceKm: 2,
      approvalMode: "open",
      missingToMin: 1,
      friends: [],
    },
  ],
  organizing: null,
  previous: null,
  hasPrevious: true,
  days: [3, 10, 21],
  byMonth: null,
  plan: "free",
  ...changes,
})

/** The same for whoever stayed at home. */
export const aCouchRecap = (changes: Partial<Recap> = {}): Recap =>
  aRecap({
    persona: "couch",
    numbers: { events: 0, hours: null, activities: 0 },
    activities: [],
    days: [],
    crew: { friends: [], others: 0, newPeople: 0 },
    topPlace: null,
    travelledKm: null,
    ...changes,
  })
