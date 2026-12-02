# Přezdívka a celé jméno (#346)

Přezdívku (`User.nickname`) vidí všichni, celé jméno (`User.name`, tj. jméno a příjmení) jen ti, kdo mají k člověku blízko:

- on sám,
- jeho přátelé (přijaté přátelství, #307),
- kdo spravuje akci, na kterou se přihlásil (čekající nebo schválená přihláška): organizátor a u akce skupiny aktivní správce skupiny, stejně jako `canManageEvent`. Platí i po skončení akce (hodnocení účastníků); stažená, odmítnutá nebo zrušená přihláška ne,
- aktivní správce skupiny, kde je členem nebo o členství žádá (zablokovaný člen ne).

Nepřihlášený nevidí celé jméno nikoho. Superadmin v administraci pracuje s celým jménem (moderace), jinde platí stejné pravidlo jako pro ostatní.

Rozhoduje backend: každé API, které vrací jiné lidi, se jednou zeptá `PersonNameService.closeTo(viewerId, ids)` (nebo `namesFor`) a pošle `nickname` vždy a `fullName` jen blízkým, ostatním `null`. Pole `name` jiných lidí žádná odpověď neposílá. Dotazy jsou čisté funkce v [`domain/close-people-where.ts`](domain/close-people-where.ts) s testy pro každou roli.

Přezdívku a jméno nastavuje registrace a profil, pravidla v [`shared/auth/domain/name-policy.ts`](../../shared/auth/domain/name-policy.ts) a v [modulu profile](../profile/README.md).
