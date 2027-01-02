import type { ReactNode } from "react"

export type PlanRow = { label: string; free: ReactNode; plus: ReactNode }

export function PlanComparison({ rows }: { rows: PlanRow[] }) {
  return (
    <table className="w-full border-collapse text-left text-body">
      <caption className="sr-only">Co obsahují tarify Free a Plus</caption>
      <thead>
        <tr className="border-b border-border">
          <th
            scope="col"
            className="py-3 pr-4 font-normal text-muted-foreground"
          >
            <span className="sr-only">Funkce</span>
          </th>
          <th
            scope="col"
            className="w-1/4 py-3 pr-4 type-card-heading"
          >
            Free
          </th>
          <th
            scope="col"
            className="w-1/4 py-3 type-card-heading"
          >
            Plus
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.label}
            className="border-b border-border align-top"
          >
            <th
              scope="row"
              className="py-3 pr-4 font-normal"
            >
              {row.label}
            </th>
            <td className="py-3 pr-4">
              <span className="inline-flex items-center gap-1">{row.free}</span>
            </td>
            <td className="py-3 font-semibold">
              <span className="inline-flex items-center gap-1">{row.plus}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
