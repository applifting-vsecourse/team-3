import { Button } from "@/components/ui/button"

export function CatalogNotice({
  isPending,
  label,
  onRetry,
}: {
  isPending: boolean
  label: string
  onRetry: () => void
}) {
  return (
    <div className="space-y-2 rounded-xl border border-card-border bg-card p-4">
      <p
        role="status"
        className="text-sm text-muted-foreground"
      >
        {isPending ? `Načítám ${label}…` : `Teď nemůžu načíst ${label}.`}
      </p>
      {!isPending ? (
        <Button
          type="button"
          variant="outline"
          onClick={onRetry}
        >
          Zkusit znovu
        </Button>
      ) : null}
    </div>
  )
}
