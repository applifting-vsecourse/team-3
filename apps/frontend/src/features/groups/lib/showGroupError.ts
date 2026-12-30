import { toast } from "sonner"

export const showGroupError = (error: Error) => toast.error(error.message)
