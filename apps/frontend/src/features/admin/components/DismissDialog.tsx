import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2, X } from "lucide-react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Textarea } from "@/components/ui/textarea"

import { useDismissReports, type ReportRef } from "@/features/admin/hooks/useReportDecisions"

// the same limit as the API's DismissReportsDto
const REASON_MAX_LENGTH = 500

const schema = z.object({
  reason: z
    .string()
    .trim()
    .max(REASON_MAX_LENGTH, `Důvod může mít nejvýš ${REASON_MAX_LENGTH} znaků`),
})

type DismissDialogProps = {
  targets: readonly ReportRef[]
  /** „Zamítnout nahlášení“, „Zamítnout“, „Zamítnout vybrané“. */
  label: string
  /** After it's done, with how many reports it closed. */
  onDismissed: (dismissed: number) => void
}

/**
 * „Zamítnout nahlášení“ (#71): the target's open reports close without an intervention. The
 * reason is optional and goes only to the history of interventions.
 */
export function DismissDialog({ targets, label, onDismissed }: DismissDialogProps) {
  const [isOpen, setIsOpen] = useState(false)
  const dismiss = useDismissReports()
  const form = useForm<z.input<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { reason: "" },
  })
  const isMany = targets.length > 1

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(isNowOpen) => {
        setIsOpen(isNowOpen)
        if (!isNowOpen) form.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          // „Zamítnout vybrané“ with nothing picked
          disabled={targets.length === 0}
        >
          <X />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <Form {...form}>
          <form
            noValidate
            onSubmit={form.handleSubmit(async ({ reason }) => {
              try {
                const { dismissed } = await dismiss.mutateAsync({ targets, reason: reason.trim() })
                onDismissed(dismissed)
                setIsOpen(false)
              } catch {
                // useDismissReports' caller says why; the reason stays in the field
              }
            })}
            className="flex flex-col gap-4"
          >
            <DialogHeader>
              <DialogTitle>
                {isMany ? "Zamítnout vybraná nahlášení?" : "Zamítnout nahlášení?"}
              </DialogTitle>
              <DialogDescription>
                Nahlášení se uzavřou bez zásahu. Kdo nahlásil, nic se nedozví a může nahlásit znovu.
              </DialogDescription>
            </DialogHeader>
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Důvod (nepovinné)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="např. Bez konkrétního porušení pravidel."
                      className="min-h-20"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>Zůstane jen v historii zásahů.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            {dismiss.isError ? (
              <p
                role="alert"
                className="text-sm text-destructive"
              >
                {dismiss.error.message}
              </p>
            ) : null}
            <DialogFooter>
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="outline"
                >
                  Zpět
                </Button>
              </DialogClose>
              <Button
                type="submit"
                disabled={dismiss.isPending}
              >
                {dismiss.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                Zamítnout
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
