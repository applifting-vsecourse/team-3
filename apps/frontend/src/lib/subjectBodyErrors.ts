import { apiValidationMessages } from "@/lib/api-client"

type SubjectBodyField = "subject" | "body"

// Which field a validation message of the API is about: the DTOs word them per field
// („Napiš předmět“, „Předmět může mít…“, „Napiš text zprávy“, „Text může mít…“, review #395).
// One it doesn't recognise still shows, in the dialog's Alert.
const FIELD_OF_MESSAGE: [RegExp, SubjectBodyField][] = [
  [/předmět/i, "subject"],
  [/text/i, "body"],
]

/**
 * The API's refusal of a subject-and-text message, „Napsat účastníkům“ (#176) and „Napsat
 * členům“ (#194, QA-A182): what belongs to a field, and the rest for the dialog's Alert.
 */
export const subjectBodyErrorsOf = (error: unknown) => {
  const errors: Partial<Record<SubjectBodyField, string>> = {}
  const rest: string[] = []
  for (const message of apiValidationMessages(error)) {
    const field = FIELD_OF_MESSAGE.find(([words]) => words.test(message))?.[1]
    if (field && !errors[field]) errors[field] = message
    else if (!field) rest.push(message)
  }
  return { errors, rest }
}
