/** A friend in a circle: the initial large, the nickname and how many events we were both at. */
export function RecapFriend({ name, together }: { name: string; together: number }) {
  return (
    <span className="flex size-full flex-col items-center justify-center gap-1 bg-hero px-2 text-on-hero">
      <span
        aria-hidden
        className="font-heading text-[clamp(2rem,6dvh,3rem)] leading-none font-extrabold"
      >
        {name.charAt(0).toLocaleUpperCase("cs")}
      </span>
      <span className="line-clamp-2 max-w-full leading-tight font-semibold wrap-break-word">
        {name}
      </span>
      <span className="text-sm">{`${together}× spolu`}</span>
    </span>
  )
}
