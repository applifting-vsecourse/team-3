import type { QueueTarget } from "@/features/admin/api/reportQueueApi"
import { isResolvedByBlock } from "@/features/admin/lib/isResolvedByBlock"

import { BlockDecision } from "./BlockDecision"
import { DismissDecision } from "./DismissDecision"
import { MainDecision } from "./MainDecision"

/**
 * The decision of an open target (#71, Figma S-01d), set apart by weight: the main
 * intervention dark („Deaktivovat akci“, „Smazat hodnocení“), „Zamítnout nahlášení“ outlined,
 * blocking the person behind it red on its own line. Each answers all the target's reports.
 * A group's main decision is „Deaktivovat skupinu“ (decided by the team 7. 12., beyond Adela's
 * design); a reported user's main decision is the block itself.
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
