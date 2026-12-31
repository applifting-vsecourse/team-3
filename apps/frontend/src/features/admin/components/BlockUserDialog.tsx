import { useState, type ReactNode } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useQuery } from "@tanstack/react-query"
import { Ban, Loader2 } from "lucide-react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { chip, chipDefault } from "@/components/FilterChip/FilterChip"
import { FormDialog } from "@/components/FormDialog/FormDialog"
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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import { REASON_MAX_LENGTH } from "@/lib/validation/limits"

import { blockPreviewQueryOptions } from "@/features/admin/api/blockPreviewApi"
import { useBlockUser } from "@/features/admin/hooks/useModerateUser"
import {
  BLOCK_REASON_KINDS,
  blockConsequences,
  cancelHint,
  type BlockPreview,
} from "@/features/admin/lib/blockUser"

const schema = z.object({
  reasonKind: z.enum(["spam", "dangerous", "repeated", "other"], {
    error: "Vyber důvod zablokování",
  }),
  reason: z
    .string()
    .trim()
    .min(1, "Napiš, proč uživatele blokuješ")
    .max(REASON_MAX_LENGTH, `Důvod může mít nejvýš ${REASON_MAX_LENGTH} znaků`),
  upcoming: z.enum(["cancel", "deactivate"]),
})

type FormValues = z.input<typeof schema>

type BlockUserDialogProps = {
  userId: string
  /** The button that opens it. */
  trigger: { label: string; variant?: "outline" | "ghost"; className?: string }
  /** After the block, before the dialog closes: the page's toast and where it goes next. */
  onBlocked: () => unknown
  /** Shown when the block fails; the dialog stays open with what was filled in. */
  onFailed: (error: Error) => void
  /**
   * One more sentence under what the block does, where it opens from — a report the block
   * leaves open (review #698): „Tohle nahlášení zůstane otevřené…“.
   */
  note?: string
}

/**
 * „Zablokovat uživatele?“ (#71, Figma S-02b): what a block does to this user, the reason's kind
 * and text (the user gets both by e-mail), and whether the upcoming events they organize are
 * cancelled with an e-mail to the people signed up or only deactivated, to come back with an
 * unblock. Správa's report queue and panel and the user's profile open the same dialog.
 */
export function BlockUserDialog({
  userId,
  trigger,
  onBlocked,
  onFailed,
  note,
}: BlockUserDialogProps) {
  const [isOpen, setIsOpen] = useState(false)
  const block = useBlockUser(userId)
  const preview = useQuery({ ...blockPreviewQueryOptions(userId), enabled: isOpen })
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { reason: "", upcoming: "cancel" } as FormValues,
  })

  return (
    <FormDialog
      isOpen={isOpen}
      hasUnsavedText={form.formState.isDirty}
      isSending={block.isPending || form.formState.isSubmitting}
      onOpenChange={(isNowOpen) => {
        setIsOpen(isNowOpen)
        if (!isNowOpen) form.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant={trigger.variant ?? "outline"}
          className={trigger.className ?? "self-start"}
        >
          <Ban />
          {trigger.label}
        </Button>
      </DialogTrigger>
      <DialogContent shape="panel">
        <Form {...form}>
          <form
            noValidate
            onSubmit={form.handleSubmit(async (values) => {
              try {
                await block.mutateAsync({ ...values, reason: values.reason.trim() })
              } catch (error) {
                onFailed(error as Error)
                return
              }
              await onBlocked()
              setIsOpen(false)
              form.reset()
            })}
            className="flex flex-col gap-6"
          >
            <DialogHeader>
              <DialogTitle>Zablokovat uživatele?</DialogTitle>
              <DialogDescription className="sr-only">
                Co blokace udělá, důvod a co bude s akcemi, které pořádá.
              </DialogDescription>
            </DialogHeader>
            <Consequences
              preview={preview.data}
              isLoading={preview.isPending}
              isError={preview.isError}
            />
            {note ? <p className="text-sm">{note}</p> : null}
            <FormField
              control={form.control}
              name="reasonKind"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Důvod *</FormLabel>
                  <FormControl>
                    <ToggleGroup
                      type="single"
                      value={field.value ?? ""}
                      // a second click would empty it; the kind stays then
                      onValueChange={(next) => {
                        if (next) field.onChange(next)
                      }}
                      spacing={2}
                      className="flex-wrap"
                    >
                      {BLOCK_REASON_KINDS.map((kind) => (
                        <ToggleGroupItem
                          key={kind.value}
                          value={kind.value}
                          variant="outline"
                          className={cn(
                            chip,
                            chipDefault,
                            "data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:font-semibold data-[state=on]:text-background",
                          )}
                        >
                          {kind.label}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem className="-mt-3">
                  <FormLabel className="sr-only">Popis důvodu *</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="např. Akce lákají na investice místo sportu."
                      className="min-h-24"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>Důvod dostane e-mailem a zůstane v historii.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            {preview.data && preview.data.upcomingEvents > 0 ? (
              <FormField
                control={form.control}
                name="upcoming"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel id={`block-upcoming-${userId}`}>
                      Nadcházející akce, které pořádá
                    </FormLabel>
                    <RadioGroup
                      aria-labelledby={`block-upcoming-${userId}`}
                      value={field.value}
                      onValueChange={field.onChange}
                      className="gap-1"
                    >
                      <UpcomingOption
                        id={`block-cancel-${userId}`}
                        value="cancel"
                        title="Zrušit"
                        hint={cancelHint(preview.data.signedUp)}
                      />
                      <UpcomingOption
                        id={`block-deactivate-${userId}`}
                        value="deactivate"
                        title="Jen deaktivovat"
                        hint="zmizí bez e-mailu, s odblokováním se vrátí."
                      />
                    </RadioGroup>
                  </FormItem>
                )}
              />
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
                variant="destructive"
                disabled={block.isPending}
              >
                {block.isPending ? <Loader2 className="size-4 animate-spin" /> : <Ban />}
                Zablokovat
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </FormDialog>
  )
}

function Consequences({
  preview,
  isLoading,
  isError,
}: {
  preview: BlockPreview | undefined
  isLoading: boolean
  isError: boolean
}) {
  let body: ReactNode
  if (preview) {
    body = (
      <ul className="flex flex-col gap-1 text-sm">
        {blockConsequences(preview).map((line) => (
          <li
            key={line}
            className="before:mr-1.5 before:content-['•']"
          >
            {line}
          </li>
        ))}
      </ul>
    )
  } else if (isError) {
    // the block itself still works; only the summary is missing
    body = (
      <p className="text-sm">
        Odhlásí se všude a znovu se nepřihlásí, profil zmizí. Víc se teď nepodařilo načíst.
      </p>
    )
  } else if (isLoading) {
    body = (
      <div
        className="flex flex-col gap-2"
        aria-label="Načítám, co se stane"
      >
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-4 w-3/5" />
      </div>
    )
  }
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">Co se stane</h3>
      {body}
      <p className="text-sm text-muted-foreground">Blokace jde vrátit v historii.</p>
    </section>
  )
}

function UpcomingOption({
  id,
  value,
  title,
  hint,
}: {
  id: string
  value: string
  title: string
  hint: string
}) {
  return (
    <label
      htmlFor={id}
      className="flex min-h-10 cursor-pointer items-start gap-3 py-2 text-sm"
    >
      <RadioGroupItem
        id={id}
        value={value}
      />
      <span>
        <span className="font-semibold">{title}</span> – {hint}
      </span>
    </label>
  )
}
