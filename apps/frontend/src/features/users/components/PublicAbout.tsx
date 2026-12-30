import { ActivityTag } from "@/components/ActivityTag/ActivityTag"

import type { PublicProfile } from "@/features/users/api/publicProfile"

/** „O mně“: what they wrote and their interests. */
export function PublicAbout({ profile }: { profile: PublicProfile }) {
  return (
    <section
      className="flex min-w-0 flex-col gap-6"
      aria-labelledby="about"
    >
      {profile.bio ? (
        <div className="flex flex-col gap-2">
          <h2
            id="about"
            className="type-feature"
          >
            O <span className="highlight-keyword">mně</span>
          </h2>
          {/* written by the person: as they wrote it (DESIGN.md › Copy) */}
          <p className="max-w-2xl break-words whitespace-pre-line">{profile.bio}</p>
        </div>
      ) : (
        <h2
          id="about"
          className="sr-only"
        >
          O mně
        </h2>
      )}
      <div className="flex flex-col gap-3">
        <h3
          id="interests"
          className="text-sm font-semibold"
        >
          Koníčky
        </h3>
        {profile.interests.length ? (
          <ul
            aria-labelledby="interests"
            className="flex flex-wrap gap-2"
          >
            {profile.interests.map((interest) => (
              <li key={interest.id}>
                <ActivityTag
                  name={interest.name}
                  className="border border-tile-border"
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Zájmy zatím nejsou vyplněné.</p>
        )}
      </div>
    </section>
  )
}
