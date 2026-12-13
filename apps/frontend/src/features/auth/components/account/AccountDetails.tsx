import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"

/**
 * „Přihlašovací údaje“ on Nastavení (Verča 5. 12.): who the account is — the nickname others
 * see, the full name only the close ones see (#346), the e-mail to sign in with. The avatar menu
 * names only the nickname and the e-mail; the rest is here. The old @username (before #37) is
 * left out on purpose.
 */
export function AccountDetails({
  nickname,
  name,
  email,
}: {
  nickname: string
  name: string
  email: string
}) {
  const rows = [
    ["Přezdívka", nickname],
    ["Jméno a příjmení", name],
    ["E-mail", email],
  ] as const
  return (
    <section
      className="flex flex-col gap-3"
      aria-labelledby="account-details-heading"
    >
      <h3
        id="account-details-heading"
        className="text-body font-semibold"
      >
        Přihlašovací údaje
      </h3>
      <dl className="flex flex-col gap-3">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex min-w-0 flex-col gap-0.5"
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="break-words">{value || "–"}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">
        Přezdívku a jméno změníš v{" "}
        <Link
          to={ROUTES.editProfile}
          className="text-foreground underline underline-offset-4"
        >
          Upravit profil
        </Link>
        , e-mail níž.
      </p>
    </section>
  )
}
