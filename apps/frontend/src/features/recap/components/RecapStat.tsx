/** A number with its word next to the big one: „9 hodin“. */
export function RecapStat({ value, unit }: { value: number; unit: string }) {
  return (
    <p className="flex items-baseline gap-2">
      <span className="font-heading text-4xl leading-none font-extrabold">{value}</span>
      <span className="font-semibold">{unit}</span>
    </p>
  )
}
