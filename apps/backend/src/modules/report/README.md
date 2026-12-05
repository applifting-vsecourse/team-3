# Nahlášení (#542, #67, B-061)

„Nahlásit“ u akce, profilu, skupiny a hodnocení (i bez komentáře) pro přihlášené. Frontu superadmina (B-062) popisuje [`modules/admin/README.md`](../admin/README.md#nahlášení-542-67-b-062).

## `POST /api/reports`

Běžný uživatel nahlásí akci, uživatele, skupinu nebo hodnocení přes `POST /api/reports` (modul `report`, jen přihlášený s ověřeným e-mailem a potvrzeným věkem): `targetType` `event`|`user`|`group`|`rating`|`participant_rating`, `targetId`, `reason` (`spam` = Spam nebo podvod, `inappropriate`, `dangerous`, `other`) a nepovinná poznámka `note` (oříznutá, max. 500 znaků). Jedna otevřená nahláška od jednoho člověka na jeden cíl: druhá se pod zámkem řádku nahlašujícího nezapíše, takže opakované odeslání nic nezdvojí, a odpověď to řekne (viz níže). Nahlášený se nikde nedozví, kdo to byl, a nahlášení samo nic neskryje.

Kdo co nahlásí (jinak 404, jako by cíl neexistoval, nebo 409 s kódem):

- **Akce** (`event`): zveřejněná nebo zrušená; ne organizátor ani aktivní správce její skupiny (409 `OWN_EVENT`, #67 – detail jim odkaz nedává, API teď řekne totéž). Deaktivovaná nebo smazaná akce a akce jen pro členy mimo skupinu je 404.
- **Uživatel** (`user`): ne sám sebe (409 `CANNOT_REPORT_SELF`); zablokovaný nebo smazaný účet je 404.
- **Skupina** (`group`, #67): kdokoli, i člen; ne její aktivní správce (409 `OWN_GROUP`). Deaktivovaná skupina 409 `GROUP_INACTIVE` – stránka říká „Skupina už není aktivní“ a není co řešit. Neznámá 404.
- **Hodnocení akce účastníkem** (`rating`, #67): vidí ho organizátor (/profil, Správa akce) a u akce skupiny její aktivní správci – jen ti ho nahlásí, ostatní 404. Ne autor (409 `OWN_RATING`).
- **Hodnocení účastníka organizátorem** (`participant_rating`, #67): hodnocený (na /profil, i z akce jen pro členy) a kdokoli, když je na jeho veřejném profilu (veřejná akce, účet není zablokovaný ani smazaný), jinak 404. Ne autor – organizátor akce (409 `OWN_RATING`).
- U obou hodnocení i samotné hvězdičky bez komentáře (#67, review #605): zlomyslná 1★ bez slova je stejně nahlásitelná jako urážlivý komentář. Smazané hodnocení (superadminem) nebo akce, která není zveřejněná, je 404.

Odpověď 200 `{ hasOpenReport }`: `false` = nové nahlášení, `true` = tento člověk má nahlášení téhož cíle ještě otevřené, nic nového se nezapsalo a dialog místo poděkování napíše „Už jsi to nahlásil(a), superadmin se tím zabývá.“ (#67). Neprozradí to nic, co by nahlašující nevěděl: týká se jen jeho vlastního nahlášení. Po vyřešení nebo zamítnutí superadminem (`status = resolved`, `rejected`) jde nahlásit znovu a odpověď je zase `false`.

## Snímek nahlášeného hodnocení (`targetSnapshot`, #67)

Autor hodnocení ho může 14 dní od konce akce měnit (B-060). Aby superadmin rozhodoval o tom, co bylo nahlášeno, a ne o pozdější verzi, uloží se u `rating` a `participant_rating` při nahlášení do `report.targetSnapshot` (JSON) hvězdičky a komentář tak, jak byly v tu chvíli, přečtené pod stejným zámkem jako rozhodnutí: `{ stars, organizerStars, comment }` (`stars` = hvězdičky akce u `rating`, hvězdičky účastníka u `participant_rating`; `organizerStars` jen u `rating`, jinak `null`; `comment` je `null` u hodnocení bez komentáře). U ostatních cílů a u nahlášení z doby před #67 je `null`. Opakované nahlášení snímek nepřepíše: nic nového se nezapíše. Čte ho `toRatingSnapshot` v [`domain/report.ts`](domain/report.ts), co je v JSONu jiného, je `null`.

## Osobní údaje

- **Nahlášený** se nedozví, kdo ho nahlásil: nahlašujícího vrací jen `GET /api/admin/reports`. Ani jeho vlastní export neříká, že ho někdo nahlásil.
- **Export nahlašujícího** (`GET /api/me/export`, `reportsFiled`) má všechna jeho nahlášení všech typů: typ cíle, důvod, poznámku, stav, datum a u hodnocení `reportedRating` = snímek (co sám viděl citované v dialogu), bez jména autora a bez id cíle.
- **Zrušení účtu nahlašujícího:** nahlášení zůstanou pod „Smazaný uživatel“ (fronta i historie je potřebuje), snímky v nich taky, nejsou jeho.
- **Zrušení účtu autora hodnocení** (review #574 BE-2): snímky jeho hodnocení se v nahlášeních smažou (`targetSnapshot = NULL`), protože jsou to jeho slova. U `rating` jde o hodnocení, která napsal jako účastník, u `participant_rating` o hodnocení účastníků jeho akcí (autor je organizátor akce). Nahlášení samotná zůstanou. Hodnocení zůstává pod „Smazaný uživatel“ jako každé (B-080), takže fronta ukáže jeho současný text. Dělá to `deleteAccount` v [`modules/account`](../account/README.md).
- **Zrušený účet jako cíl:** fronta ho ukáže jako „účet je zrušený“ bez odkazu (review #545).
