import { PersonRow } from "@/components/PersonRow/PersonRow"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"

/** „Spravuje“ on the group's page. */
export function GroupAdmins({ admins }: { admins: GroupDetail["admins"] }) {
  return (
    <section
      aria-labelledby="group-admins"
      className="flex flex-col gap-1"
    >
      <h2
        id="group-admins"
        className="text-caption font-medium text-muted-foreground"
      >
        Spravuje
      </h2>
      <ul>
        {admins.map((admin) => (
          <li
            key={admin.id}
            // Figma: Person row ends with a hairline
            className="border-b border-border py-3"
          >
            <PersonRow
              name={admin.nickname}
              fullName={admin.fullName}
              userId={admin.id}
              description="Správce skupiny"
            />
          </li>
        ))}
      </ul>
    </section>
  )
}
