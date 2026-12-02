export {
  NAME_MIN_LENGTH,
  NAME_MAX_LENGTH,
  NICKNAME_MAX_LENGTH,
  lastNameSchema,
  nameProblem,
  nameSchema,
  nicknameProblem,
  nicknameSchema,
} from "@/lib/validation/name"

/** #346: who sees what, said under the nickname in the sign-up and the profile. */
export const NICKNAME_DESCRIPTION =
  "Pod přezdívkou tě uvidí všichni. Celé jméno jen přátelé, organizátoři akcí, na které se hlásíš, a správci tvých skupin."
