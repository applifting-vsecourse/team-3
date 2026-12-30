import { toast } from "sonner"

import type { QueueTarget } from "@/features/admin/api/reportQueueApi"
import { BlockUserDialog } from "@/features/admin/components/BlockUserDialog"
import { blockLabel } from "@/features/admin/lib/reportQueue"

/** „Zablokovat organizátora / správce / autora / uživatele“: red, apart from the rest. */
export function BlockDecision({
  person,
  isResolvedByBlock,
}: {
  person: NonNullable<QueueTarget["responsible"]>
  isResolvedByBlock: boolean
}) {
  return (
    <BlockUserDialog
      userId={person.id}
      trigger={{
        label: blockLabel(person.role),
        variant: "ghost",
        className: "self-start text-destructive hover:text-destructive",
      }}
      note={
        isResolvedByBlock
          ? undefined
          : "Tohle nahlášení blokace nevyřídí: zůstane otevřené a rozhodneš o něm zvlášť."
      }
      onBlocked={() =>
        toast.success(
          isResolvedByBlock
            ? "Účet je zablokovaný a nahlášení vyřízená."
            : "Účet je zablokovaný. Nahlášení tady zůstává otevřené.",
        )
      }
      onFailed={(error) => toast.error(error.message)}
    />
  )
}
