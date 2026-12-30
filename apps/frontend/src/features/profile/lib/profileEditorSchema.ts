import { z } from "zod"

import { nameProblem, nicknameProblem } from "@/lib/validation/name"

import { profileInputSchema, type ProfileInput } from "@/features/profile/api/profileSchemas"

/**
 * #346: /profil/upravit checks the first name and surname only once changed, as the wizard does
 * the nickname: an account from before with a one-word name (or from Google) has no surname and
 * still saves its bio or interests. A changed one has to be filled in and pass the name rule.
 */
export function editSchema(initial: Pick<ProfileInput, "firstName" | "lastName">) {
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

export function onboardingSchema(initialNickname: string, minimumInterests: number) {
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
