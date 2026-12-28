import { useRef } from "react"
import { useMutation } from "@tanstack/react-query"
import { NetworkError, TimeoutError } from "ky"
import { z } from "zod"

import { api, HTTPError } from "@/lib/api-client"

import type { OnboardingPreferences } from "@/features/onboarding/lib/onboardingFlow"

const resultSchema = z.object({
  onboardingCompletedAt: z.string(),
  localitySlug: z.string().nullable(),
  hasInterests: z.boolean(),
  /** #346: the nickname as saved */
  nickname: z.string().optional(),
})

export type OnboardingResult = z.infer<typeof resultSchema>
/** Where the saved wizard leads: the events, or Najdi parťáka (#84). */
export type OnboardingNext = "events" | "partners"

type FinishInput = OnboardingPreferences | FormData | null

export type OnFinishOnboarding = (
  result: OnboardingResult,
  hasSubmittedPreferences: boolean,
  next: OnboardingNext,
) => Promise<void>

/** Leaving the wizard: with the preferences, with a profile, or without saving. One at a time. */
export function useFinishOnboarding(onFinish: OnFinishOnboarding) {
  const requestPending = useRef(false)
  const nextStop = useRef<OnboardingNext>("events")
  const finish = useMutation({
    mutationFn: async (input: FinishInput) => {
      const request =
        input instanceof FormData
          ? api.post("me/profile/onboarding/profile", { body: input })
          : input
            ? api.post("me/profile/onboarding", { json: input })
            : api.post("me/profile/onboarding/skip", {
                json: {},
                // The backend returns the existing completion marker on repeat.
                retry: {
                  limit: 1,
                  methods: ["post"],
                  statusCodes: [408, 500, 502, 503, 504],
                  retryOnTimeout: true,
                },
              })
      return resultSchema.parse(await request.json())
    },
    onSuccess: (result, input) => onFinish(result, input !== null, nextStop.current),
    onSettled: () => {
      requestPending.current = false
    },
  })

  /** `null` leaves without saving; undefined (an incomplete choice) does nothing. */
  function submit(
    input: OnboardingPreferences | null | undefined,
    next: OnboardingNext = "events",
  ) {
    if (requestPending.current || input === undefined) return
    requestPending.current = true
    nextStop.current = next
    finish.mutate(input)
  }

  async function submitProfile(input: FinishInput | undefined) {
    if (requestPending.current || input === undefined) return
    requestPending.current = true
    nextStop.current = "events"
    await finish.mutateAsync(input)
  }

  const errorMessage = finish.isError ? "Nastavení se nepodařilo uložit. Zkus to znovu." : undefined
  let exitError: string | undefined
  if (finish.isError) {
    const error = finish.error
    exitError =
      error instanceof NetworkError ||
      error instanceof TimeoutError ||
      (error instanceof HTTPError && error.response.status < 500)
        ? error.message
        : "Průvodce se nepodařilo přeskočit. Zkus to znovu."
  }

  return {
    isPending: finish.isPending,
    reset: finish.reset,
    submit,
    submitProfile,
    errorMessage,
    exitError,
  }
}
