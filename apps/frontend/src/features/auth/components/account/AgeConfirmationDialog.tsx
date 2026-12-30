import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Download, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { api } from "@/lib/api-client"

import { accountSummaryQueryOptions } from "@/features/auth/api/accountApi"
import { useDownloadMyData } from "@/features/auth/hooks/useAccountActions"
import { useSession } from "@/features/auth/hooks/useSession"
import { useSignOut } from "@/features/auth/hooks/useSignOut"

import { DeleteAccountDialog } from "./DeleteAccountDialog"

/**
 * Existing and Google accounts confirm once; e-mail sign-ups confirm in the form. Who isn't 18
 * deletes the account right here (QA-A245, GDPR art. 17): signing out alone would leave the
 * name, e-mail and photo from Google behind, and nothing else is open before confirming.
 */
export function AgeConfirmationDialog() {
  const { user } = useSession()
  const isAsking = user?.ageConfirmedAt === null
  // what deleting would ask for (the password, or the phrase for a Google account)
  const download = useDownloadMyData()
  const summary = useQuery({
    ...accountSummaryQueryOptions(user?.id ?? ""),
    enabled: isAsking && Boolean(user?.id),
  })
  const queryClient = useQueryClient()
  const signOut = useSignOut()
  const confirm = useMutation({
    mutationFn: () => api.post("me/confirm-age", { json: { ageConfirmed: true } }).json(),
    onSuccess: async () => {
      await queryClient.invalidateQueries()
    },
  })

  return (
    <Dialog open={isAsking}>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Potvrď svůj věk</DialogTitle>
          <DialogDescription>
            HobbyHub je určený pro osoby od 18 let. Pro pokračování potvrď, že ti je alespoň 18 let.
          </DialogDescription>
        </DialogHeader>
        {confirm.error ? (
          <Alert variant="destructive">
            <AlertDescription>Potvrzení věku se nepovedlo. Zkus to prosím znovu.</AlertDescription>
          </Alert>
        ) : null}
        {signOut.error ? (
          <Alert variant="destructive">
            <AlertDescription>Odhlášení se nepovedlo. Zkus to prosím znovu.</AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => signOut.mutate()}
            disabled={signOut.isPending || confirm.isPending}
          >
            {signOut.isPending ? <Loader2 className="animate-spin" /> : null}
            Odhlásit se
          </Button>
          <Button
            onClick={() => confirm.mutate()}
            disabled={confirm.isPending || signOut.isPending}
          >
            {confirm.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            Potvrzuji, že mi je alespoň 18 let
          </Button>
        </DialogFooter>
        {summary.data ? (
          <div className="flex flex-col gap-2 border-t pt-4">
            <p className="text-sm text-muted-foreground">
              Není ti 18? Účet i s tvými údaji můžeš smazat. Data si předtím můžeš stáhnout.
            </p>
            <div className="flex flex-wrap gap-2">
              {/* the deletion says „stáhni si je nejdřív“: the way to do it is here (QA-A348) */}
              <Button
                variant="outline"
                disabled={download.isPending}
                onClick={() =>
                  download.mutate(undefined, {
                    onError: (error) => toast.error(error.message),
                  })
                }
              >
                {download.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Download className="size-4" />
                )}
                Stáhnout moje data
              </Button>
              <DeleteAccountDialog summary={summary.data} />
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
