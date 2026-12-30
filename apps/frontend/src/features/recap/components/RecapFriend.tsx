/** A friend inside a circle: the nickname and how many events we were both at. */
export function RecapFriend({ name, together }: { name: string; together: number }) {
  return (
    <span className="flex w-full flex-col px-3">
      <span className="truncate type-row-title">{name}</span>
      <span className="text-sm">{`${together}× spolu`}</span>
    </span>
  )
}
