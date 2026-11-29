import { useId, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Flag, Loader2 } from "lucide-react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { Alert, AlertDescription } from "@/components/ui/alert"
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
import {
  REPORT_REASON_LABELS,
  reportReasonSchema,
  type ReportTargetType,
} from "@/lib/reportReasons"
import { cn } from "@/lib/utils"

import { REPORT_NOTE_MAX_LENGTH, useReport } from "@/features/reports/api/reportsApi"

export const REPORT_THANKS = "Díky, podíváme se na to. Nahlášený se nedozví, kdo to nahlásil."

const REASON_REQUIRED = "Vyber, co se děje"

const schema = z.object({
  // "" until something is picked, so the radio group starts empty
  reason: z.union([reportReasonSchema, z.literal("")]).refine((value) => value !== "", {
    message: REASON_REQUIRED,
  }),
  note: z
    .string()
    .trim()
    .max(REPORT_NOTE_MAX_LENGTH, `Poznámka může mít nejvýš ${REPORT_NOTE_MAX_LENGTH} znaků`),
})

type ReportDialogProps = {
  targetType: ReportTargetType
  targetId: string
  /** The trigger and the title: „Nahlásit akci“, „Nahlásit uživatele“. */
  label: string
  className?: string
}

/**
 * „Nahlásit“ (#542, PO-17): a quiet link at the bottom of an event's detail or a public profile,
 * then a dialog with the reason (Spam nebo podvod / Nevhodný obsah / Nebezpečné chování / Něco
 * jiného), an optional note and „Odeslat“. Once sent, the dialog says thanks and that the
 * reported won't learn who it was; a second report of the same target is thanked the same.
 */
export function ReportDialog({ targetType, targetId, label, className }: ReportDialogProps) {
  const id = useId()
  const [isOpen, setIsOpen] = useState(false)
  const [isSent, setIsSent] = useState(false)
  const report = useReport()
  const [error, setError] = useState<string | null>(null)
  const form = useForm<z.input<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { reason: "", note: "" },
  })

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(isNowOpen) => {
        setIsOpen(isNowOpen)
        if (!isNowOpen) {
          form.reset()
          setIsSent(false)
          setError(null)
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          // quiet, but a 40 px target on a phone (DESIGN.md › Accessibility)
          className={cn("h-10 self-start px-2 text-muted-foreground", className)}
        >
          <Flag />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        {isSent ? (
          <>
            <DialogHeader>
              <DialogTitle>Nahlášení je odeslané</DialogTitle>
              <DialogDescription>{REPORT_THANKS}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button
                  type="button"
                  // the form with the focused „Odeslat“ is gone: focus moves here, not to the body
                  // eslint-disable-next-line jsx-a11y/no-autofocus -- replaces the focused button
                  autoFocus
                >
                  Zavřít
                </Button>
              </DialogClose>
            </DialogFooter>
          </>
        ) : (
          <Form {...form}>
            <form
              noValidate
              onSubmit={form.handleSubmit(async ({ reason, note }) => {
                if (reason === "") return
                setError(null)
                try {
                  await report.mutateAsync({
                    targetType,
                    targetId,
                    reason,
                    note: note.trim() === "" ? null : note.trim(),
                  })
                  setIsSent(true)
                } catch (sendError) {
                  // the API's reason in Czech; what was filled in stays to try again
                  setError(
                    sendError instanceof Error
                      ? sendError.message
                      : "Nahlášení se nepodařilo odeslat.",
                  )
                }
              })}
              className="flex flex-col gap-4"
            >
              <DialogHeader>
                <DialogTitle>{label}</DialogTitle>
                <DialogDescription>
                  Uvidí to jen správce HobbyHubu. Nahlášený se nedozví, kdo to nahlásil.
                </DialogDescription>
              </DialogHeader>
              {error ? (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              ) : null}
              <FormField
                control={form.control}
                name="reason"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel id={`${id}-reason-label`}>Co se děje? *</FormLabel>
                    <FormControl>
                      <RadioGroup
                        // a <label for> can't name a radiogroup; this does
                        aria-labelledby={`${id}-reason-label`}
                        ref={field.ref}
                        value={field.value}
                        onValueChange={field.onChange}
                        className="gap-1"
                      >
                        {reportReasonSchema.options.map((reason) => (
                          <Label
                            key={reason}
                            htmlFor={`${id}-${reason}`}
                            className="min-h-10 cursor-pointer gap-3 font-normal"
                          >
                            <RadioGroupItem
                              id={`${id}-${reason}`}
                              value={reason}
                            />
                            {REPORT_REASON_LABELS[reason]}
                          </Label>
                        ))}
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
                    <FormLabel>Poznámka</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="např. V popisu prodává permanentky do fitka."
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
                  disabled={report.isPending}
                >
                  {report.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                  Odeslat
                </Button>
              </DialogFooter>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  )
}
