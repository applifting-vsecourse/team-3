import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2 } from "lucide-react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"

import { FormDialog } from "@/components/FormDialog/FormDialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { emailField } from "@/lib/validation/emailField"

import { useSendGroupInviteEmail } from "@/features/groups/hooks/useGroupInvite"

const schema = z.object({
  email: emailField,
})

type FormValues = z.infer<typeof schema>

/**
 * The address and „Poslat“. The e-mail carries a one-time link like the one
 * to copy, valid 7 days, for whoever opens it; the address isn't kept, so no list waits here
 * (PO 6.–7. 12.).
 */
export function EmailInviteDialog({
  groupId,
  isOpen,
  onClose,
  onCloseAutoFocus,
}: {
  groupId: string
  isOpen: boolean
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
}) {
  const send = useSendGroupInviteEmail(groupId)
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  })
  const close = () => {
    send.reset()
    form.reset()
    onClose()
  }

  return (
    <FormDialog
      isOpen={isOpen}
      hasUnsavedText={form.formState.isDirty}
      isSending={send.isPending}
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen) close()
      }}
    >
      <DialogContent
        shape="panel"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogTitle>Pozvánka e-mailem</DialogTitle>
        <DialogDescription>
          Pošleme odkaz s pozvánkou. Kdo ho otevře, je rovnou členem bez schvalování, i když ještě
          nemá účet. Odkaz platí 7 dní a jde použít jednou.
        </DialogDescription>
        <Form {...form}>
          <form
            noValidate
            className="flex flex-col gap-3"
            onSubmit={form.handleSubmit(
              ({ email }) =>
                send.mutate(email, {
                  onSuccess: () => {
                    toast.success("Pozvánka je odeslaná.")
                    form.reset()
                  },
                }),
              // the refusal of the last address says nothing about this one
              () => send.reset(),
            )}
          >
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>E-mail</FormLabel>
                  <div className="flex items-start gap-2">
                    <FormControl>
                      <Input
                        type="email"
                        autoComplete="email"
                        maxLength={254}
                        className="h-11 min-w-0 flex-1"
                        {...field}
                      />
                    </FormControl>
                    <Button
                      type="submit"
                      size="lg"
                      className="h-11"
                      disabled={send.isPending}
                    >
                      {send.isPending ? <Loader2 className="animate-spin" /> : null}
                      Poslat
                    </Button>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            {send.isError ? (
              <Alert variant="destructive">
                <AlertDescription>{send.error.message}</AlertDescription>
              </Alert>
            ) : null}
          </form>
        </Form>
        <DialogFooter>
          <DialogClose asChild>
            <Button
              variant="outline"
              disabled={send.isPending}
            >
              Zavřít
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </FormDialog>
  )
}
