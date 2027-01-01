/** „O skupině“ on the group's page; nothing without a description. */
export function GroupAbout({ description }: { description: string | null }) {
  if (!description) return null
  return (
    <section
      aria-labelledby="group-about"
      className="flex flex-col gap-2"
    >
      <h2
        id="group-about"
        className="type-card-heading"
      >
        O skupině
      </h2>
      <p className="text-body whitespace-pre-line">{description}</p>
    </section>
  )
}
