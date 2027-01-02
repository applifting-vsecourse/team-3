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
      // the picked one dark, as every segment of a switch (DESIGN.md › Colour)
      // a phone needs a 40 px touch target (DESIGN.md › Accessibility)
      className="group h-10 gap-1.5 px-3 text-foreground data-[state=active]:bg-hero data-[state=active]:font-semibold data-[state=active]:text-on-hero group-data-[variant=default]/tabs-list:data-[state=active]:shadow-none sm:h-9.5"
    >
      {/* a phone's switch is the words alone (Figma S-02), they fill its width */}
      <span className="contents max-sm:hidden">{icon}</span>
      {label}
      {/* the space keeps „Akce 540“ apart for a screen reader; flex ignores it */}
      {count === undefined ? null : " "}
      {count === undefined ? null : (
        <span className="text-caption text-muted-foreground group-data-[state=active]:text-on-hero-muted">
          {count}
        </span>
      )}
    </TabsTrigger>
  )
}
