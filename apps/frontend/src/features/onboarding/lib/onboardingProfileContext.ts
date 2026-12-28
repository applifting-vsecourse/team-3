import type { ActivityCategory, Locality } from "@/lib/catalog/catalogSchemas"

/** What the route's profile step gets from the wizard. */
export type OnboardingProfileContext = {
  locality: Locality
  interestIds: string[]
  categories: ActivityCategory[]
  localities: Locality[]
  onBack: () => void
  onSkip: () => Promise<void>
  onSave: (profile: FormData) => Promise<void>
  /**
   * The decision's „Ukazovat mě v Najdi parťáka“, null until the switch was touched: the profile
   * step sends it with the rest through `withPartnerChoice` (PO 29. 11.).
   */
  isPartnerVisibleChoice: boolean | null
}
