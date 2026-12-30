import { toast } from "sonner"

/** A failed decision says why and keeps its dialog open with what was written. */
export const showDecisionError = (error: Error) => {
  toast.error(error.message)
  throw error
}
