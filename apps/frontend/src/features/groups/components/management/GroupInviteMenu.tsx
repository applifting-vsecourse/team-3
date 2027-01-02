import { useRef, useState } from "react"
import { Link2, Mail, Share, UserPlus } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { shareLink } from "@/components/ShareLinkButton/ShareLinkButton"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"

import { EmailInviteDialog } from "./EmailInviteDialog"
import { InviteLinksDialog } from "./InviteLinksDialog"
import { InviteOption } from "./InviteOption"
import { QUICK_ACTION_CLASS, QuickActionContent } from "./QuickAction"
import { groupInviteText } from "./ShareGroupInviteButton"

/**
 * „Pozvat do skupiny“ (#352): a window with the three ways, each with its one-line difference —
 * whether the admins approve. Sharing the group's page is gone while the group recruits nobody
 * (#606), as nobody could join from there; the other two skip the approval, so they stay.
 */
export function GroupInviteMenu({ group }: { group: GroupDetail }) {
  const [step, setStep] = useState<"menu" | "links" | "email" | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  // the option that opened the next window is gone with this one, so the focus would be lost
  const returnFocus = (event: Event) => {
    event.preventDefault()
    triggerRef.current?.focus()
  }
  const pagePath = ROUTES.groupDetail.replace("$groupId", encodeURIComponent(group.id))

  return (
    <>
      <Dialog
        open={step === "menu"}
        onOpenChange={(isOpen) => setStep(isOpen ? "menu" : null)}
      >
        <DialogTrigger asChild>
          <Button
            ref={triggerRef}
            variant="ghost"
            className={QUICK_ACTION_CLASS}
            aria-label="Pozvat do skupiny"
          >
            <QuickActionContent
              icon={UserPlus}
              shortLabel="Pozvat"
              label="Pozvat do skupiny"
              description="Odkazem nebo e-mailem"
            />
          </Button>
        </DialogTrigger>
        <DialogContent
          shape="panel"
          onCloseAutoFocus={(event) => {
            // the next window has the focus already
            if (step !== null) event.preventDefault()
          }}
        >
          <DialogHeader>
            <DialogTitle>Pozvat do skupiny</DialogTitle>
            <DialogDescription>Vyber, jak lidi pozveš.</DialogDescription>
          </DialogHeader>
          <ul className="-mx-2 flex flex-col">
            {group.recruitingPaused ? null : (
              <InviteOption
                icon={Share}
                label="Sdílet stránku skupiny"
                description={
                  group.type === "closed"
                    ? "Kdo stránku otevře, požádá o členství a ty žádost schválíš."
                    : "Kdo stránku otevře, přidá se sám."
                }
                onSelect={() =>
                  void shareLink({
                    path: pagePath,
                    title: group.name,
                    text: groupInviteText(group.name),
                    shouldUseShareSheet: true,
                  })
                }
              />
            )}
            <InviteOption
              icon={Link2}
              label="Odkaz bez schvalování"
              description="Přidá se přes něj jeden člověk bez schvalování. Platí 7 dní."
              onSelect={() => setStep("links")}
            />
            <InviteOption
              icon={Mail}
              label="Pozvánka e-mailem"
              description="Stejný odkaz, pošleme ho na e-mail za tebe."
              onSelect={() => setStep("email")}
            />
          </ul>
        </DialogContent>
      </Dialog>
      <InviteLinksDialog
        groupId={group.id}
        isOpen={step === "links"}
        onClose={() => setStep(null)}
        onCloseAutoFocus={returnFocus}
      />
      <EmailInviteDialog
        groupId={group.id}
        isOpen={step === "email"}
        onClose={() => setStep(null)}
        onCloseAutoFocus={returnFocus}
      />
    </>
  )
}
