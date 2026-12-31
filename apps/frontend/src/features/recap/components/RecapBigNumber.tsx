/** The one number the card is about, over its word. */
export function RecapBigNumber({ value, unit }: { value: number; unit: string }) {
  return (
    <p className="flex flex-wrap items-end gap-x-3 gap-y-2">
      <span className="type-story-number">{value}</span>
      <span className="type-story-title">{unit}</span>
    </p>
  )
}
