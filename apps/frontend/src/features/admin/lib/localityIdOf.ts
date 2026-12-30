import type { Locality } from "@/lib/catalog/catalogSchemas"

export const localityIdOf = (slug: string | undefined, localities: Locality[] | undefined) =>
  slug ? localities?.find((locality) => locality.slug === slug)?.id : undefined
