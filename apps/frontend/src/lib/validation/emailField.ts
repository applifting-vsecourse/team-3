import { z } from "zod"

/** An e-mail in any form: the same rule and the same words everywhere. */
export const emailField = z.string().trim().min(1, "Vyplň e-mail").email("Tohle není platný e-mail")
