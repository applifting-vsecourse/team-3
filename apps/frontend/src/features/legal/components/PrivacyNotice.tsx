import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"

import { LegalArticle, LegalList, LegalSection } from "@/features/legal/components/LegalArticle"

/** #153: what the sign-up asks to acknowledge. Only what the app really stores and shows. */
export function PrivacyNotice() {
  return (
    <LegalArticle
      title="Zpracování osobních údajů"
      lead="Jaké údaje o tobě HobbyHub má, k čemu je potřebuje a kdo je uvidí."
      seeAlso={{ to: ROUTES.terms, label: "Podmínky užívání" }}
    >
      <LegalSection title="Kdo s údaji pracuje">
        <p>
          HobbyHub je studentský projekt, který vyvíjí tým studentů při výuce na Vysoké škole
          ekonomické v Praze (VŠE). Tvoje údaje má jen tento projekt. Není za ním žádná firma a
          údaje nikomu neprodáváme ani je nedáváme kvůli reklamě.
        </p>
      </LegalSection>

      <LegalSection title="Jaké údaje máme">
        <LegalList>
          <li>Jméno, příjmení, přezdívku a e-mail z registrace.</li>
          <li>
            Heslo, ale ne v čitelné podobě: jen jeho otisk (hash), ze kterého se heslo zpátky
            zjistit nedá.
          </li>
          <li>
            Co doplníš do profilu: uživatelské jméno, text O mně, fotku, domovskou lokalitu a zájmy.
          </li>
          <li>
            Nastavení: kdo vidí části profilu, jestli tě ukazuje Najdi parťáka a které e-maily
            chceš.
          </li>
          <li>
            Akce a skupiny, které zakládáš, na které se hlásíš nebo které si ukládáš, čekací listiny
            a zprávy u žádostí.
          </li>
          <li>
            Hodnocení, která dáváš a dostáváš, zprávy účastníkům a oznámení skupinám, která posíláš,
            a tvoje nahlášení.
          </li>
          <li>
            Přátelství, pozvánky, koho v Najdi parťáka přeskočíš a kdy posíláš žádosti o přátelství.
          </li>
          <li>Upozornění a záznam o tom, jaké plánované e-maily ti odešly.</li>
          <li>Tarif, platby (jen simulované) a promování tvých akcí.</li>
          <li>
            Když tě někdo nahlásí nebo když tě zablokuje správce HobbyHubu či správce skupiny,
            záznam o tom i s důvodem.
          </li>
          <li>
            Čas registrace, souhlasu s podmínkami užívání, potvrzení věku a dokončení úvodního
            nastavení.
          </li>
          <li>
            Když se přihlašuješ přes Google, jméno, e-mail a profilovou fotku z tvého účtu Google a
            přihlašovací údaje, které nám k tomu Google předá. Heslo k Googlu nevidíme.
          </li>
          <li>
            Kvůli přihlášení přihlašovací cookie a u každého přihlášení IP adresu a typ prohlížeče.
          </li>
          <li>
            Když tě správce skupiny pozve e-mailem, tvou e-mailovou adresu, i když u nás ještě nemáš
            účet. Vidí ji správci té skupiny.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="K čemu je potřebujeme">
        <p>
          Jen k tomu, aby HobbyHub fungoval: aby šlo přihlásit, aby organizátor věděl, kdo na akci
          jde, a abychom ti mohli poslat e-mail k účtu, třeba odkaz na ověření adresy nebo na nové
          heslo.
        </p>
      </LegalSection>

      <LegalSection title="Kdo je uvidí">
        <LegalList>
          <li>Ostatní uživatelé tě u akcí a skupin uvidí pod přezdívkou.</li>
          <li>
            Celé jméno uvidí jen lidé, kteří k tobě mají blízko: tvoji přátelé, kdo spravuje akci,
            na kterou se přihlásíš, a správci skupiny, kde jsi členem nebo o členství žádáš.
          </li>
          <li>
            V Najdi parťáka tě uvidí lidé z okolí se stejnými koníčky: přezdívku, zájmy, přibližnou
            vzdálenost a počet společných proběhlých akcí, nikdy které. Je to zapnuté, vypnout to
            jde v úpravě profilu.
          </li>
          <li>E-mail ostatním uživatelům neukazujeme.</li>
          <li>Ke všem údajům má přístup tým projektu, který aplikaci spravuje.</li>
        </LegalList>
      </LegalSection>

      <LegalSection title="Služby, přes které HobbyHub běží">
        <LegalList>
          <li>
            E-maily k účtu odcházejí přes e-mailovou službu, která k tomu potřebuje tvou adresu.
          </li>
          <li>
            Mapa a našeptávač míst se načítají ze služeb OpenStreetMap a Photon. Tvůj prohlížeč se k
            nim připojuje, takže vidí tvou IP adresu, ne tvůj účet.
          </li>
          <li>
            Přihlášení přes Google probíhá u Googlu, takže Google ví, že se do HobbyHubu
            přihlašuješ.
          </li>
          <li>
            Podle IP adresy odhadneme, ve kterém městě jsi, aby seznamy akcí a skupin začínaly ve
            tvém okolí. Odhad děláme u sebe z tabulky{" "}
            <a
              href="https://db-ip.com"
              className="font-medium text-foreground underline underline-offset-4"
            >
              IP Geolocation by DB-IP
            </a>{" "}
            (licence CC BY 4.0). Adresu ani odhad nikam neukládáme. Lokalitu, kterou si vybereš, si
            pamatuje jen tvůj prohlížeč.
          </li>
          <li>Reklamní ani analytické cookies nepoužíváme.</li>
        </LegalList>
      </LegalSection>

      <LegalSection title="Jak dlouho">
        <p>
          Údaje máme, dokud máš účet. Po smazání účtu zůstanou bez jména a e-mailu jen hodnocení,
          zprávy, nahlášení, záznamy o zásazích správce a platby, protože na ně odkazují akce a
          ostatní uživatelé. Jde o výukový projekt, takže se data můžou smazat i dřív.
        </p>
        <p>
          Adresu z pozvánky do skupiny máme jen, dokud pozvánka čeká: po přijetí nebo zrušení ji
          smažeme hned, nepoužitou nejpozději hodinu po vypršení (pozvánka platí 14 dní).
        </p>
      </LegalSection>

      <LegalSection title="Tvoje práva">
        <p>
          Můžeš chtít vědět, jaké údaje o tobě máme, nechat je opravit nebo je smazat i s účtem.
          Jméno, přezdívku a fotku opravíš v{" "}
          <Link
            to={ROUTES.editProfile}
            className="font-medium text-foreground underline underline-offset-4"
          >
            úpravě profilu
          </Link>
          , e-mail a heslo změníš, údaje stáhneš a účet smažeš v{" "}
          <Link
            to={ROUTES.settings}
            className="font-medium text-foreground underline underline-offset-4"
          >
            Nastavení
          </Link>
          .
        </p>
      </LegalSection>
    </LegalArticle>
  )
}
