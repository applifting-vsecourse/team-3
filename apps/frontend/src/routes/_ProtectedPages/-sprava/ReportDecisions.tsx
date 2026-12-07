import { useQueryClient } from "@tanstack/react-query"
import { Ban, Trash2, X } from "lucide-react"
import { toast } from "sonner"

import { adminKeys } from "@/features/admin/api/adminApi"
import type { QueueTarget } from "@/features/admin/api/reportQueueApi"
import { useBlockUser } from "@/features/admin/hooks/useModerateUser"
import {
  useDeleteRating,
  useDismissReports,
  type ReportRef,
} from "@/features/admin/hooks/useReportDecisions"
import { countLabel } from "@/features/admin/lib/directory"
import { DISMISS_DIALOG, dismissedToast } from "@/features/admin/lib/dismissal"
import { blockLabel } from "@/features/admin/lib/reportQueue"
import { HideEventDialog } from "@/features/events/components/HideEventDialog"
import { ReasonDialog } from "@/features/events/components/ReasonDialog"
import { useHideEvent } from "@/features/events/hooks/useModerateEvent"

/** A failed decision says why and keeps its dialog open with what was written. */
const failed = (error: Error) => {
  toast.error(error.message)
  throw error
}

/**
 * The decision of an open target (#71, Figma S-01d), set apart by weight: the main
 * intervention dark („Deaktivovat akci“, „Smazat hodnocení“), „Zamítnout nahlášení“ outlined,
 * blocking the person behind it red on its own line. Each answers all the target's reports.
 * A group has no main intervention (superadmin's group deactivation isn't in the design) and a
 * reported user's main decision is the block itself.
 */
export function ReportDecisions({ target, viewerId }: { target: QueueTarget; viewerId: string }) {
  return (
    <div className="flex flex-col gap-3">
      {/* a phone: full width one under another (Figma S-01) */}
      <div className="grid gap-2 lg:flex lg:flex-wrap">
        <MainDecision
          target={target}
          viewerId={viewerId}
        />
        <DismissDecision
          target={target}
          label="Zamítnout nahlášení"
        />
      </div>
      {target.responsible && !target.responsible.isAdmin ? (
        <BlockDecision
          person={target.responsible}
          isResolvedByBlock={isResolvedByBlock(target, new Date())}
        />
      ) : null}
    </div>
  )
}

/**
 * „Zamítnout nahlášení“ in Nahlášení, „Zamítnout“ in a panel of Akce a lidé (Figma S-02d): all
 * the target's open reports, with why (#596), confirmed in a dialog.
 */
export function DismissDecision({ target, label }: { target: ReportRef; label: string }) {
  const dismiss = useDismissReports()
  return (
    <ReasonDialog
      trigger={{ label, icon: <X />, variant: "outline", className: "" }}
      title="Zamítnout nahlášení?"
      {...DISMISS_DIALOG}
      submit={{ label: "Zamítnout", variant: "default" }}
      isPending={dismiss.isPending}
      onSubmit={(note) =>
        dismiss
          .mutateAsync({ targets: [target], note })
          .then(({ dismissed }) => dismissedToast(dismissed, "Nahlášení je zamítnuté."), failed)
      }
    />
  )
}

function MainDecision({ target, viewerId }: { target: QueueTarget; viewerId: string }) {
  if (target.targetType === "event" && target.context?.kind === "event") {
    // a deactivated or cancelled event has nothing more to deactivate
    return target.context.status === "published" ? (
      <HideDecision
        eventId={target.targetId}
        viewerId={viewerId}
      />
    ) : null
  }
  if (
    (target.targetType === "rating" || target.targetType === "participant_rating") &&
    target.rating
  ) {
    return (
      <DeleteRatingDecision
        kind={target.targetType}
        ratingId={target.targetId}
      />
    )
  }
  return null
}

function HideDecision({ eventId, viewerId }: { eventId: string; viewerId: string }) {
  const queryClient = useQueryClient()
  const hide = useHideEvent(eventId, viewerId)
  return (
    <HideEventDialog
      isMainAction
      isPending={hide.isPending}
      onHide={(reason) =>
        hide.mutateAsync(reason).then(async () => {
          toast.success("Akce je deaktivovaná a nahlášení vyřízená.")
          await queryClient.invalidateQueries({ queryKey: adminKeys.all() })
        }, failed)
      }
    />
  )
}

function DeleteRatingDecision({
  kind,
  ratingId,
}: {
  kind: "rating" | "participant_rating"
  ratingId: string
}) {
  const remove = useDeleteRating({ kind, id: ratingId })
  return (
    <ReasonDialog
      trigger={{ label: "Smazat hodnocení", icon: <Trash2 />, variant: "default" }}
      title="Smazat hodnocení?"
      description="Hodnocení zmizí z akce, profilu i průměrů. Autor o tom nedostane zprávu."
      label="Důvod smazání *"
      placeholder="např. Urážky místo hodnocení akce."
      requiredMessage="Napiš, proč hodnocení mažeš"
      submit={{ label: "Smazat", variant: "destructive" }}
      isPending={remove.isPending}
      onSubmit={(reason) =>
        remove
          .mutateAsync(reason)
          .then(() => toast.success("Hodnocení je smazané a nahlášení vyřízená."), failed)
      }
    />
  )
}

/**
 * Whether blocking the person behind the target resolves its reports (review #698): only what
 * the block takes down — the profile, and an upcoming published event, which the block
 * deactivates (QA-A025). A group, a rating or a past event stays public, its reports open.
 */
const isResolvedByBlock = (target: QueueTarget, now: Date): boolean =>
  target.targetType === "user" ||
  (target.targetType === "event" &&
    target.context?.kind === "event" &&
    target.context.status === "published" &&
    target.context.startsAt > now)

/** „Zablokovat organizátora / správce / autora / uživatele“: red, apart from the rest. */
function BlockDecision({
  person,
  isResolvedByBlock,
}: {
  person: NonNullable<QueueTarget["responsible"]>
  isResolvedByBlock: boolean
}) {
  const block = useBlockUser(person.id)
  return (
    <ReasonDialog
      trigger={{
        label: blockLabel(person.role),
        icon: <Ban />,
        variant: "ghost",
        className: "self-start text-destructive hover:text-destructive",
      }}
      title={`Zablokovat uživatele ${person.name}?`}
      description={`Odhlásí se ze všech zařízení, nic nového nezaloží ani se nepřihlásí na akci a profil ostatní neuvidí. Nadcházející akce, které pořádá, se deaktivují. Blokace vyřídí nahlášení profilu a těch akcí${
        isResolvedByBlock ? "" : ", tohle zůstane otevřené a rozhodneš o něm zvlášť"
      }. Odblokovat jde ve Správě v Akce a lidé.`}
      label="Důvod zablokování *"
      placeholder="např. Opakovaně zakládá podvodné akce."
      requiredMessage="Napiš, proč uživatele blokuješ"
      submit={{ label: "Zablokovat", variant: "destructive" }}
      isPending={block.isPending}
      onSubmit={(reason) =>
        block
          .mutateAsync(reason)
          .then(
            () =>
              toast.success(
                isResolvedByBlock
                  ? "Účet je zablokovaný a nahlášení vyřízená."
                  : "Účet je zablokovaný. Nahlášení tady zůstává otevřené.",
              ),
            failed,
          )
      }
    />
  )
}

/** „Zamítnout vybrané“ (#71, Figma S-01d): the picked targets' open reports, with why (#596). */
export function DismissSelectedDecision({
  picked,
  onDone,
}: {
  picked: readonly ReportRef[]
  onDone: () => void
}) {
  const dismiss = useDismissReports()
  return (
    <ReasonDialog
      trigger={{
        label: "Zamítnout vybrané",
        icon: <X />,
        variant: "outline",
        className: "",
        disabled: picked.length === 0,
      }}
      title={`Zamítnout nahlášení u ${countLabel(picked.length, ["cíle", "cílů", "cílů"])}?`}
      {...DISMISS_DIALOG}
      submit={{ label: "Zamítnout", variant: "default" }}
      isPending={dismiss.isPending}
      onSubmit={(note) =>
        dismiss.mutateAsync({ targets: picked, note }).then(({ dismissed }) => {
          dismissedToast(
            dismissed,
            `Zamítnuto ${countLabel(dismissed, ["nahlášení", "nahlášení", "nahlášení"])}.`,
          )
          onDone()
        }, failed)
      }
    />
  )
}
