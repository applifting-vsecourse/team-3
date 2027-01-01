import { useId, useState, type RefObject } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Flag, Loader2 } from "lucide-react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { FormDialog } from "@/components/FormDialog/FormDialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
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

/** A second report while the first is open (#67): nothing new is written, nothing to thank for. */
export const REPORT_ALREADY = "Nahlášení už máme, správce HobbyHubu se jím zabývá."

const starsLabel = ({ stars, organizerStars }: NonNullable<ReportDialogProps["stars"]>) =>
  (organizerStars ?? null) === null
    ? `★ ${stars}`
    : `akce ★ ${stars} · organizátor ★ ${organizerStars}`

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
  /** The trigger and the title: „Nahlásit akci“, „Nahlásit uživatele“, „Nahlásit skupinu“. */
  label: string
  /**
   * A title other than the trigger (#67): in a list of ratings the trigger is a short
   * „Nahlásit“, the dialog says „Nahlásit hodnocení“.
   */
  title?: string
  /**
   * The trigger's name where a short label repeats in a list (#67): „Nahlásit hodnocení od
   * Petry Malé“. It starts with the label, so the name contains the shown text (WCAG 2.5.3).
   */
  triggerName?: string
  /** What is reported, quoted in the dialog (#67): a rating's comment, so nobody guesses which. */
  quote?: string | null
  /**
   * A rating's stars (#67), shown when it has no comment to quote: „★ 1“, or for a rating of an
   * event „akce ★ 2 · organizátor ★ 1“.
   */
  stars?: { stars: number; organizerStars?: number | null }
  className?: string
  /**
   * Opened from elsewhere, e.g. the friendship menu on a profile (N46): then it has no trigger of
   * its own, the menu item is the way in.
   */
  isOpen?: boolean
  onOpenChange?: (isOpen: boolean) => void
  /**
   * Opened from a menu, whose item is gone once the dialog closes: the focus goes back here, to
   * the menu's button, not to <body> (review #429).
   */
  returnFocusTo?: RefObject<HTMLElement | null>
}

/**
 * „Nahlásit“ (#542, PO-17; #67): a quiet link at the bottom of an event's detail, a public
 * profile or a group's page, or beside a rating's comment, then one dialog for all of them with the reason (Spam nebo podvod / Nevhodný obsah / Nebezpečné chování / Něco
 * jiného), an optional note and „Odeslat“. Once sent, the dialog says thanks and that the
 * reported won't learn who it was; a second report of the same target while the first is open
 * says the HobbyHub admin is on it already (#67).
 */
export function ReportDialog({
  targetType,
  targetId,
  label,
  title = label,
  triggerName,
  quote,
  stars,
  className,
  isOpen: isOpenFromOutside,
  onOpenChange,
  returnFocusTo,
}: ReportDialogProps) {
  const id = useId()
  const [isOwnOpen, setIsOwnOpen] = useState(false)
  const isControlled = isOpenFromOutside !== undefined
  const isOpen = isOpenFromOutside ?? isOwnOpen
  const setIsOpen = (isNowOpen: boolean) => {
    setIsOwnOpen(isNowOpen)
    onOpenChange?.(isNowOpen)
  }
  /** What the dialog says once sent: thanks, or that it was reported already (#67). */
  const [sent, setSent] = useState<"new" | "already" | null>(null)
  const report = useReport()
  const [error, setError] = useState<string | null>(null)
  const form = useForm<z.input<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { reason: "", note: "" },
  })

  return (
    <FormDialog
      isOpen={isOpen}
      hasUnsavedText={form.formState.isDirty && !sent}
      isSending={report.isPending}
      onOpenChange={(isNowOpen) => {
        setIsOpen(isNowOpen)
        if (!isNowOpen) {
          form.reset()
          setSent(null)
          setError(null)
        }
      }}
    >
      {isControlled ? null : (
        <DialogTrigger asChild>
          <Button
            variant="ghost"
            aria-label={triggerName}
            // quiet, but a 40 px target on a phone (DESIGN.md › Accessibility)
            className={cn("h-10 self-start px-2 text-muted-foreground", className)}
          >
            <Flag />
            {label}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent
        shape="panel"
        onCloseAutoFocus={
          returnFocusTo
            ? (event) => {
                event.preventDefault()
                returnFocusTo.current?.focus()
              }
            : undefined
        }
      >
        {sent ? (
          <>
            <DialogHeader>
              <DialogTitle>
                {sent === "already" ? "Už nahlášeno" : "Nahlášení je odeslané"}
              </DialogTitle>
              <DialogDescription>
                {sent === "already" ? REPORT_ALREADY : REPORT_THANKS}
              </DialogDescription>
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
                  const { hasOpenReport } = await report.mutateAsync({
                    targetType,
                    targetId,
                    reason,
                    note: note.trim() === "" ? null : note.trim(),
                  })
                  setSent(hasOpenReport ? "already" : "new")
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
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>
                  Uvidí to jen správce HobbyHubu. Nahlášený se nedozví, kdo to nahlásil.
                </DialogDescription>
              </DialogHeader>
              {quote?.trim() ? (
                // written by someone: whole and as they wrote it, in quotes as PersonRow shows it
                <p className="text-sm break-words whitespace-pre-line">„{quote}“</p>
              ) : stars ? (
                // stars alone (#67): nothing to quote, so which rating it is
                <p className="text-sm">{starsLabel(stars)} · bez komentáře</p>
              ) : null}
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
    </FormDialog>
  )
}
