import { useState, type ComponentType } from "react"
import { ChevronDown, ChevronRight, Link2, Mail, Share, UserPlus } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { ACTION_ROW_CLASS, ActionRowContent } from "@/components/ActionRow/ActionRow"
import { shareLink } from "@/components/ShareLinkButton/ShareLinkButton"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { cn } from "@/lib/utils"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { EmailInviteDialog } from "@/features/groups/components/EmailInviteDialog"
import { InviteLinksDialog } from "@/features/groups/components/InviteLinksDialog"
import { groupInviteText } from "@/features/groups/components/ShareGroupInviteButton"

/**
 * „Pozvat do skupiny“ in the group's management (#352, Figma D-07h, D-07hd, D-07h1, D-07hd1): one
 * disclosure in place of „Sdílet pozvánku“, which would read the same as the new invites (team
 * 5. 12.). It opens three ways, each with its one-line difference — whether the admins approve:
 *
 * - „Sdílet stránku skupiny“: the share sheet or a copied link to the group's page, as before;
 *   gone while the group recruits nobody (#606), as nobody could join from there;
 * - „Odkaz bez schvalování“: a one-time link to copy (D-07ld), its holder joins at once;
 * - „Pozvánka e-mailem“: the same link, sent from the app (D-07id).
 *
 * Both are valid 7 days for one person, with nothing to choose and nothing listed (PO 6.–7. 12.,
 * #742). It always starts closed, also as the alone admin's next step (uživatelka 5. 12.).
 */
export function GroupInviteMenu({ group, isRow = false }: { group: GroupDetail; isRow?: boolean }) {
  const [isOpen, setIsOpen] = useState(false)
  const [dialog, setDialog] = useState<"links" | "email" | null>(null)
  const pagePath = ROUTES.groupDetail.replace("$groupId", encodeURIComponent(group.id))

  return (
    <Collapsible
      open={isOpen}
      onOpenChange={setIsOpen}
      className="flex flex-col"
    >
      <CollapsibleTrigger asChild>
        {/* among the group's actions a row (N39); the alone admin's next step an outline */}
        <Button
          variant={isRow ? "ghost" : "outline"}
          size={isRow ? undefined : "lg"}
          className={isRow ? ACTION_ROW_CLASS : "h-11 w-full justify-start"}
        >
          <ActionRowContent
            icon={UserPlus}
            trailing={
              <ChevronDown
                aria-hidden
                className={cn("size-4 transition-transform", isOpen && "rotate-180")}
              />
            }
          >
            Pozvat do skupiny
          </ActionRowContent>
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="flex flex-col pt-1 pl-4">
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
            onSelect={() => setDialog("links")}
          />
          <InviteOption
            icon={Mail}
            label="Pozvánka e-mailem"
            description="Stejný odkaz, pošleme ho na e-mail za tebe."
            onSelect={() => setDialog("email")}
          />
        </ul>
      </CollapsibleContent>
      <InviteLinksDialog
        groupId={group.id}
        isOpen={dialog === "links"}
        onClose={() => setDialog(null)}
      />
      <EmailInviteDialog
        groupId={group.id}
        isOpen={dialog === "email"}
        onClose={() => setDialog(null)}
      />
    </Collapsible>
  )
}

/** One way to invite: icon, name, the one sentence of difference, the arrow. */
function InviteOption({
  icon: Icon,
  label,
  description,
  onSelect,
}: {
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>
  label: string
  description: string
  onSelect: () => void
}) {
  return (
    <li>
      <Button
        variant="ghost"
        className="h-auto min-h-12 w-full justify-start gap-3 px-2 py-2 text-left whitespace-normal"
        onClick={onSelect}
      >
        <Icon
          aria-hidden
          className="size-5 shrink-0"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{label}</span>
          <span className="text-caption font-normal text-muted-foreground">{description}</span>
        </span>
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0"
        />
      </Button>
    </li>
  )
}
