import { type ReactNode } from "react"

import { TabsTrigger } from "@/components/ui/tabs"

import { type DirectoryType } from "@/features/admin/lib/directory"

export function DirectorySwitchItem({
  value,
  icon,
  label,
  count,
}: {
  value: DirectoryType
  icon: ReactNode
  label: string
  count: number | undefined
}) {
  return (
    <TabsTrigger
      value={value}
      // the active one on a card with its edge, not the kit's shadow (DESIGN.md › Surfaces)
      className="h-9 gap-1.5 px-3 data-[state=active]:border-control-border data-[state=active]:bg-card data-[state=active]:font-semibold data-[state=active]:text-foreground group-data-[variant=default]/tabs-list:data-[state=active]:shadow-none"
    >
      {/* a phone's switch is the words alone (Figma S-02), they fill its width */}
      <span className="contents max-sm:hidden">{icon}</span>
      {label}
      {/* the space keeps „Akce 540“ apart for a screen reader; flex ignores it */}
      {count === undefined ? null : " "}
      {count === undefined ? null : (
        <span className="text-caption text-muted-foreground">{count}</span>
      )}
    </TabsTrigger>
  )
}
