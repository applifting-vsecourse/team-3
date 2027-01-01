import { useId, type RefObject } from "react"
import { Link } from "@tanstack/react-router"
import { Check, Loader2, X } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { PersonAvatar } from "@/components/PersonAvatar/PersonAvatar"
import { formatRequestDay } from "@/components/RequestDecision/formatRequestTime"
import { Button } from "@/components/ui/button"
import { personLabel } from "@/lib/person"
import { zOrZe } from "@/lib/zOrZe"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"

/** The request to decide now, alone and whole: who it is, since when and what they wrote. */
export function RequestCard({
  request,
  waitingCount,
  previousResult,
  headingRef,
  isDeciding,
  onApprove,
  onReject,
}: {
  request: GroupMemberEntry
  waitingCount: number
  /** „Schváleno: …“, read out with the name once the focus comes here. */
  previousResult: string | null
  headingRef: RefObject<HTMLHeadingElement | null>
  isDeciding: boolean
  onApprove: () => void
  onReject: () => void
}) {
  const resultId = useId()
  return (
    <div className="flex flex-col items-center gap-5 rounded-2xl border border-card-border bg-card p-6 text-center text-card-foreground">
      {waitingCount > 1 ? (
        <p className="text-caption font-semibold text-muted-foreground">
          Žádost 1 {zOrZe(waitingCount)} {waitingCount}
        </p>
      ) : null}
      <PersonAvatar
        name={request.nickname}
        photoKey={request.photoKey}
        size="xl"
      />
      <div className="flex max-w-full flex-col gap-1">
        <h3
          ref={headingRef}
          tabIndex={-1}
          aria-describedby={previousResult ? resultId : undefined}
          className="type-feature wrap-break-word outline-none md:text-2xl"
        >
          {request.nickname}
        </h3>
        {previousResult ? (
          <p
            id={resultId}
            className="sr-only"
          >
            {previousResult}
          </p>
        ) : null}
        {request.fullName ? (
          <p className="text-sm text-muted-foreground">{request.fullName}</p>
        ) : null}
        <p className="text-sm text-muted-foreground">
          Chce do skupiny od {formatRequestDay(request.since)}
        </p>
      </div>
      {request.message ? (
        // their own words: kept as written, line breaks too, and never cut off
        <p className="max-w-full text-base wrap-break-word whitespace-pre-line">
          „{request.message}“
        </p>
      ) : null}
      <div className="grid w-full grid-cols-2 gap-3">
        <Button
          variant="ghost"
          className="h-11"
          disabled={isDeciding}
          aria-label={`Zamítnout žádost: ${personLabel(request)}`}
          onClick={onReject}
        >
          <X />
          Zamítnout
        </Button>
        <Button
          className="h-11"
          disabled={isDeciding}
          aria-label={`Schválit žádost: ${personLabel(request)}`}
          onClick={onApprove}
        >
          {isDeciding ? <Loader2 className="animate-spin" /> : <Check />}
          Schválit
        </Button>
      </div>
      <Button
        asChild
        variant="ghost"
        className="h-11"
      >
        <Link
          to={ROUTES.userProfile}
          params={{ userId: request.userId }}
          aria-label={`Zobrazit profil: ${personLabel(request)}`}
        >
          Zobrazit profil
        </Link>
      </Button>
    </div>
  )
}
