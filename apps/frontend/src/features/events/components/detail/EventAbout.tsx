export function EventAbout({ description }: { description: string }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="type-card-heading">O akci</h2>
      <p className="text-body whitespace-pre-line">{description}</p>
    </section>
  )
}
