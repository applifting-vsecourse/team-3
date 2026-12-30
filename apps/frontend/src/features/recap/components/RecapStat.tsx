/** A big number with its word, inside a circle. */
export function RecapStat({ value, unit }: { value: number | string; unit: string }) {
  return (
    <>
      <span className="font-heading text-5xl leading-none font-extrabold">{value}</span>
      <span className="text-sm font-semibold">{unit}</span>
    </>
  )
}
