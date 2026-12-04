import { z } from "zod"

/**
 * #346: another person as the API sends them. Everyone sees the nickname; the
 * full name (first name and surname) only the people close to them — friends,
 * who manages an event they applied to, an admin of their group, themselves.
 * The API decides: for everyone else `fullName` is null.
 */
export const personSchema = z.object({
  id: z.string(),
  nickname: z.string(),
  fullName: z.string().nullable(),
})
export type Person = z.infer<typeof personSchema>

/**
 * A person in running text (a list, a toast, a button's label): the nickname, and the full name
 * in brackets when the viewer gets it — „Petra N. (Petra Nováková)“. Rows use PersonRow instead.
 */
export const personLabel = ({ nickname, fullName }: Pick<Person, "nickname" | "fullName">) =>
  fullName ? `${nickname} (${fullName})` : nickname
