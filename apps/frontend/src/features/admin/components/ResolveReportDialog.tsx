import { useId, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Check, Loader2 } from "lucide-react"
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
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Textarea } from "@/components/ui/textarea"

// the same limit as the API's ResolveReportDto
const NOTE_MAX_LENGTH = 500

export const REPORT_OUTCOME_LABELS = {
  action_taken: "Zásah proběhl",
  dismissed: "Zamítnuto, nic se nedělo",
} as const
export type ReportOutcome = keyof typeof REPORT_OUTCOME_LABELS

const schema = z.object({
  outcome: z.enum(["action_taken", "dismissed"], { message: "Vyber, jak to dopadlo." }),
  note: z
    .string()
    .trim()
    .min(1, "Napiš, co jsi udělal(a) a proč.")
    .max(NOTE_MAX_LENGTH, `Zpráva může mít nejvýš ${NOTE_MAX_LENGTH} znaků`),
})

type ResolveReportDialogProps = {
  /** What the button names for a screen reader: „Vyřešit: Volejbal na Ladronce“. */
  targetName: string
  /** The target is deactivated, blocked or gone: only then can „Zásah proběhl“ be said (#596). */
  canAct: boolean
  isPending: boolean
  /** Resolves once it is saved and the dialog closes; rejects and the dialog stays for another try. */
  onSubmit: (outcome: ReportOutcome, note: string) => Promise<unknown>
}

/**
 * Closing a report (#596): what became of it and why, so the report is tied to the intervention
 * (PO 1. 12.). The intervention itself happens on the target's detail or profile, which the queue
 * links to; here the superadmin says it was done — possible once the target is deactivated,
 * blocked or gone, as the API checks too — or that there was nothing wrong, and writes the reason.
 */
export function ResolveReportDialog({
  targetName,
  canAct,
  isPending,
  onSubmit,
}: ResolveReportDialogProps) {
  const [isOpen, setIsOpen] = useState(false)
  const id = useId()
  const form = useForm<z.input<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { note: "" },
  })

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
          aria-label={`Vyřešit: ${targetName}`}
        >
          <Check />
          Vyřešit
        </Button>
      </DialogTrigger>
      <DialogContent>
        <Form {...form}>
          <form
            noValidate
            onSubmit={form.handleSubmit(async ({ outcome, note }) => {
              try {
                await onSubmit(outcome, note.trim())
                setIsOpen(false)
              } catch {
                // the page says why; the choice and the words stay
              }
            })}
            className="flex flex-col gap-4"
          >
            <DialogHeader>
              <DialogTitle>Vyřešit nahlášení</DialogTitle>
              <DialogDescription>
                Zpráva zůstane jen u nahlášení, nikdo ji neuvidí.
              </DialogDescription>
            </DialogHeader>
            <FormField
              control={form.control}
              name="outcome"
              render={({ field }) => (
                <FormItem>
                  <FormLabel id={`${id}-outcome-label`}>Jak to dopadlo? *</FormLabel>
                  <FormControl>
                    <RadioGroup
                      // a <label for> can't name a radiogroup; this does
                      aria-labelledby={`${id}-outcome-label`}
                      ref={field.ref}
                      value={field.value}
                      onValueChange={field.onChange}
                      className="gap-1"
                    >
                      <Label
                        htmlFor={`${id}-action_taken`}
                        className="min-h-10 cursor-pointer gap-3 font-normal"
                      >
                        <RadioGroupItem
                          id={`${id}-action_taken`}
                          value="action_taken"
                          disabled={!canAct}
                        />
                        {REPORT_OUTCOME_LABELS.action_taken}
                      </Label>
                      {canAct ? null : (
                        <p className="-mt-1 pl-7 text-sm text-muted-foreground">
                          Nejdřív zásah proveď: akci nebo skupinu deaktivuj, uživatele zablokuj,
                          hodnocení smaž.
                        </p>
                      )}
                      <Label
                        htmlFor={`${id}-dismissed`}
                        className="min-h-10 cursor-pointer gap-3 font-normal"
                      >
                        <RadioGroupItem
                          id={`${id}-dismissed`}
                          value="dismissed"
                        />
                        {REPORT_OUTCOME_LABELS.dismissed}
                      </Label>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="note"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Co jsi udělal(a) a proč? *</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Například: Akce nabízí placené služby, deaktivovaná."
                      className="min-h-24"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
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
                disabled={isPending}
              >
                {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                Vyřešit nahlášení
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
