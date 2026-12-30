import { Button } from "@/components/ui/button"

export function RateParticipantsError({
  error,
  retry,
}: {
  error: Error | undefined
  retry: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 py-6"
    >
      <p className="text-sm text-destructive">{error?.message}</p>
      <Button
        variant="outline"
        onClick={retry}
      >
        Zkusit znovu
      </Button>
    </div>
  )
}
