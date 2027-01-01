import { CardTag } from "@/components/CardTag/CardTag"

/** „Jsi členem“ on the band. */
export function GroupMemberTag() {
  return (
    <CardTag
      kind="member"
      className="w-fit border-on-hero-muted text-on-hero"
    />
  )
}
