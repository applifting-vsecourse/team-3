import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

export function NotificationsFailed({
  title,
  onRetry,
  className,
}: {
  title: string
  onRetry: () => void
  className?: string
}) {
  return (
    <Alert
      variant="destructive"
      className={className}
    >
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex items-center justify-between gap-3">
        Zkontroluj připojení a zkus to znovu.
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
        >
          Zkusit znovu
        </Button>
      </AlertDescription>
    </Alert>
  )
}
