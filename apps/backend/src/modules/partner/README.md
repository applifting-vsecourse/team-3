# Najdi parťáka (#84)

Balíček karet s lidmi z okolí, které baví to co mě. Na kartě jsou tlačítka „Teď ne“, „Vrátit“ a „Přidat“ (swipe je jen zkratka). Zadání: PO 16. 11. („10 lidí v dosahu s podobnými aktivitami, případně swipe“), brief v PR.

## Kdo je v balíčku

Pravidla jsou čisté funkce v [`domain/partner-suggestions.ts`](domain/partner-suggestions.ts) a každé má test.

- **Kdo se může ukázat** (`partnerCandidatesWhere`): ověřený e-mail, není zablokovaný ani smazaný, má dokončený onboarding a zapnuté „Ukazovat mě v Najdi parťáka“ (`User.partnerDiscoverable`, výchozí `true`, vypíná se přepínačem v úpravě profilu nebo na konci onboardingu, #555). Má domovskou lokalitu v obdélníku okruhu a aspoň jeden zájem shodný se mnou. Nikdy já, přátelé ani nikdo, s kým mám řádek `Friendship` v jakémkoli stavu a směru. Výjimkou je jeho žádost, která ještě čeká na mě: „Přidat“ ji přijme, a to je shoda (vzájemný like jako Bumble nebo Tinder). Nikdo, koho jsem za posledních 90 dní přeskočil (`PARTNER_SKIP_DAYS`).
- **Okruh** (`PARTNER_RADII_KM`): 10, 25, nebo 50 km od středu mé domovské lokality, výchozí je 10. Databáze filtruje obdélník, `rankPartners` pak řeže podle **pásma** vzdálenosti (`distanceBand`, haversine z `shared/geo/distance.ts`), ne podle přesné vzdálenosti. Hranice okruhu tak nic neprozradí jemněji než pásmo na kartě.
- **Já sám:** balíček vidím jen s dokončeným onboardingem, domovskou lokalitou a zájmy (`missing`: `onboarding`, `locality`, `interests`). Když mám „Ukazovat mě v Najdi parťáka“ vypnuté, nevidím nikoho ani já (`hidden`, vzájemnost jako Bumble Snooze). Při výchozím zapnutí se to týká jen toho, kdo si to vědomě vypnul, a přepínač to říká rovnou („Když to vypneš, neuvidíš tam nikoho ani ty.“).
- **Pořadí** (`comparePartners`): nejdřív ti, s kým jsem byl na víc akcích (`sharedEventsCount`, #555), pak ti, kdo mi už poslali žádost (první swipy tak často končí shodou), pak víc společných zájmů, pak bližší pásmo vzdálenosti a nakonec `id`, aby se pořadí nemíchalo.
- **Karta** (`PartnerSuggestion`): jen to, co ukazuje i veřejný profil (#179), tedy jméno, profilová fotka (`photoKey`, jen když ji člověk ukazuje všem, `photoVisibility: everyone`) a zájmy rozdělené na společné („Oba vás baví“) a ostatní. Dál `hasRequestedMe` („Posílá ti žádost“) a vzdálenost v **pásmu** (`distanceBand`: do 2 km, asi 5 / 10 / 25 km, do 50 km), zaokrouhlenou nahoru. Měří se mezi středy domovských lokalit, ne mezi místy, kde lidé bydlí. Dál `sharedEventsCount` („Společně na 2 akcích“, #555): kolik proběhlých akcí jsme spolu měli, jen počet, nikdy které. Nikdy e-mail, název lokality, souřadnice ani „Kam jde“.

## Společné akce (#555)

Rozhodnutí PO 29. 11. („byli jsme spolu na akcích zní jako super nápad“). Počítá se v `sharedEventsWhere` (čistá funkce s testem):

- moje i jeho účast musí být `approved` (odhlášení, odmítnutí ani vyřazení se nepočítají),
- akce je `published` (zrušená, skrytá ani smazaná se nepočítá) a už skončila (`eventOverWhere`, stejné pravidlo jako Proběhlé).

Počty pro celý balíček dá jeden `participation.groupBy` podle `userId` (`PartnerRepository.sharedEventCounts`). Řadí se podle nich celý balíček, takže se musí spočítat pro všechny v obdélníku okruhu, ne jen pro stránku, a pořád je to jeden dotaz. Bez kandidátů se dotaz nepošle. Ven jde jen číslo, nikdy které akce: veřejný profil cizím lidem neukazuje, kam kdo chodí.

## Stránkování

Balíček se při každém dotazu seřadí celý, všichni v obdélníku okruhu se společným zájmem. Omezení počtu před seřazením by vyřadilo i lidi, které pořadí dává dopředu, a stránkování by je pak už neukázalo. Vrací stránky po 20 (`PARTNER_PAGE_SIZE`) a `nextCursor`. Kurzor je místo poslední karty v pořadí, ne offset. Lidé, které mezitím přeskočím nebo přidám, z balíčku vypadnou, a offset by pak přeskočil stejný počet jiných. Kurzor obsahuje jen klíče pořadí, které jsou vidět i na kartě (společné akce, žádost, počet společných zájmů, pásmo, id), takže nic neprozradí. Cizí nebo poškozený kurzor vrátí `400 INVALID_CURSOR`, stejně jako kurzor ze starší verze bez společných akcí. Týká se to jen karty otevřené přes nasazení: další načtení balíčku (TanStack refetch začíná od první stránky) dá kurzory nové.

## API

Uživatel je vždy ze session, `:userId` je ten druhý. Všechny endpointy včetně čtení chtějí `VerifiedUserGuard`: balíček ukazuje jen ověřené lidi a zablokovaný účet nevidí nikoho.

- `GET /api/partners/suggestions?radiusKm=10&cursor=…` vrací `{ items, nextCursor, radiusKm, missing, hidden, limit }`, kde `limit` je `{ left, perDay, resetsAt, plan }` (#473, friendship README › Denní limit). Každá karta má `mutualFriendsCount`: kolik společných přátel, `null` pod 2, nikdy jména (friendship README › Společní přátelé). Podle počtu se neřadí, kurzor by ho musel nést. `missing` říká, co chybí (`onboarding`, `locality`, `interests`). `hidden` je vypnuté „Ukazovat mě“. Dokud platí jedno nebo druhé, je balíček prázdný.
- `POST /api/partners/:userId/request` je „Přidat“, tedy `FriendshipService.request` (#307) včetně upozornění a e-mailu (#86) a jeho denního limitu (viz [friendship README](../friendship/README.md) › Denní limit, `429 FRIEND_REQUEST_DAILY_LIMIT` stejně jako na `POST /api/friends/:userId`). Odpoví `{ state, limit }`, kde `state: friends` znamená „Je to shoda!“. S `?intent=accept` („Přijmout“ u karty s čekající žádostí) žádost jen přijme: když ji druhý mezitím stáhl, vrátí `409 NO_REQUEST` a nová žádost neodejde. Chyby friendship modulu (`SELF`, `USER_NOT_FOUND`, `ALREADY_*`, limit) projdou beze změny.
- `POST /api/partners/:userId/skip` je „Teď ne“. Uloží `PartnerSkip` (jeden řádek na směr dvojice, opakované přeskočení posune `createdAt`), odpoví `204`. Druhý se o přeskočení nikdy nedozví.
- `DELETE /api/partners/:userId/skip` je „Vrátit“ a přeskočení smaže, `204` i tehdy, když nebylo co mazat. Aplikace vrací jen poslední „Teď ne“. „Přidat“ se nevrací: žádost už odešla s upozorněním a ruší se na profilu („Zrušit žádost“).

## Parťáci v okolí na úvodní stránce (#474)

Přihlášený uživatel vidí na úvodní stránce za „Pro tebe“ blok s prvními třemi lidmi z balíčku (okruh 10 km) jako řádky. Pravidla jsou čisté funkce v [`domain/partner-home.ts`](domain/partner-home.ts) a o tom, jestli se blok ukáže, rozhoduje API (`isShown`), ne frontend.

- **Kdy:** profil je úplný (`missing` prázdné), „Ukazovat mě“ je zapnuté a v balíčku jsou aspoň 3 lidé (`PARTNER_HOME_SIZE`). Jinak blok vůbec není, prázdný stav na úvodní stránce by byl sekce kvůli sekci (DESIGN.md › Layout).
- **Frekvenční strop na serveru** (`User.partnersVisitedAt`, `User.partnersHomeHiddenUntil`), ne v localStorage, aby platil na všech zařízeních: po návštěvě `/partaci` se blok 7 dní neukáže (`PARTNER_HOME_AFTER_VISIT_DAYS`), „Skrýt“ ho schová na 30 dní (`PARTNER_HOME_HIDE_DAYS`). S 10 a víc přáteli (`PARTNER_HOME_MAX_FRIENDS`) se neukáže vůbec, počítají se přijatá přátelství s účtem, který není zablokovaný ani smazaný. Strop se kontroluje dřív, než se balíček sestaví.
- Bez upozornění, e-mailů a odznaků: EDPB 03/2022 považuje opakované výzvy („overloading“) za klamavý design.

API (všechno s `VerifiedUserGuard`, zápisy i s `WriteThrottlerGuard`):

- `GET /api/partners/home` vrací `{ isShown, items }`, `items` jsou karty jako v balíčku, nejvýš 3, a prázdné, když `isShown` je `false`.
- `POST /api/partners/home/hide` je „Skrýt“, `204`. Opakované skrytí počítá 30 dní znovu.
- `POST /api/partners/visit` zapíše návštěvu `/partaci` (frontend ho volá při otevření stránky), `204`.

## Proč takhle

- Tlačítka i swipe: WCAG 2.5.1 a 2.5.7 chtějí ke každému gestu ovládání jedním ukazatelem.
- Pásma místo km: útoky na dating aplikace přes vzdálenost (USENIX Security '24, „Swipe Left for Identity Theft“). Tinder ze stejného důvodu zaokrouhluje a přichytává polohu do mřížky.
- 90 dní pro „Teď ne“: Strava schová návrh na 28 dní, a my přidáváme lidi pomaleji.
- Denní limit: každé „Přidat“ znamená upozornění a e-mail cizímu člověku a friendship modul ochranu proti opakovaným žádostem nemá. Hinge má zdarma 8 lajků denně.

## Poloha a zbytkové riziko

Vzdálenost se počítá mezi středy domovských lokalit (města nebo městské části) a ukazuje se jen v pásmech. Okruh se řeže podle pásma. Domovská lokalita jde změnit nejvýš třikrát za pražský den (`HOME_LOCALITY_CHANGE_LIMIT` v modulu `profile`), takže přesouvat domov a sledovat, jak se mění pásmo člověka, jde jen pomalu. Kdo má víc účtů v různých obcích, může z pásem pořád odhadnout, ve které obci (ne kde) člověk bydlí. Víc než obec se zjistit nedá, protože jemnější poloha v databázi není. Kdo to nechce riskovat, vypne „Ukazovat mě v Najdi parťáka“.

## Na později

- **C3:** kandidáti se načítají a řadí při každé stránce znovu, i s jedním dotazem na společné akce pro celý obdélník (`userId IN (…)`). Pro malé okruhy to stačí. Při tisících lidí v okruhu by bylo lepší řadit v SQL, nebo kandidáty zastropovat až po řazení.
- **C4:** když se klíč pořadí člověka mezi stránkami změní (přidá si společný zájem, pošle mi žádost), může se posunout před kurzor a v tomhle průchodu se neukáže. Ukáže se při dalším otevření.
- **U5:** chipy na kartě by šlo skládat z `ActivityTag` (dnes vlastní styl kvůli ikoně a tichým chipům).
- **Otázky pro PO:** lime razítka. Limity (20 denně, 90 dní pro „Teď ne“) PO 29. 11. ponechal.

## Výchozí viditelnost a migrace (#555)

PO 29. 11.: „kdybychom byli hodně opatrný, tak to bude znamenat, že to budou mít všichni vyplé a pak ta funkcionalita nebude fungovat“. Migrace `20261130000000_partner_visible_default` proto jen nastaví výchozí hodnotu sloupce na `true`: **nové účty** jsou vidět hned, vypnout to jde v úpravě profilu nebo na konci onboardingu.

**Stávající účty si nechají svou hodnotu**, migrace nikoho nezapíná ani nevypíná. Od #472 (v mainu 28. 11. 22:29) platilo výchozí `false` a volba se nikam nezapisovala, takže `false` nejde rozlišit na „nikdy nevybral“ a „zapnul a zase vypnul“:

- `user` nemá čas změny volby, jen `updatedAt` celého řádku (mění ho i jméno, lokalita, zájmy);
- žádná auditní tabulka ani log změn profilu (`NotificationLog`, `FriendRequestLog` a `ModerationAction` se jí netýkají);
- onboarding se do #555 na viditelnost neptal;
- řádek `partner_skip` („Teď ne“) není důkaz: „Vrátit“ ho smaže a `POST /api/partners/:id/skip` nekontroluje, že je přeskakující viditelný.

Zapnout všechna `false` by mohlo znovu ukázat někoho, kdo se schoval; nechat je stát stojí jen menší balíček, dokud si člověk nedá „Ukázat mě“ (je na prázdné stránce Najdi parťáka i v profilu). Demo účty jsou vidět ze seedu (`ensureUser` při založení, `seed-content.ts` při každém seedu), ne z migrace.

Ověřeno na PGlite (Postgres) po všech předchozích migracích: `false` zůstane `false` (i s vlastním „Teď ne“), `true` zůstane `true`, nový řádek bez hodnoty dostane `true`. Že migrace mění jen výchozí hodnotu, hlídá `partner-visible-default.migration.spec.ts`.
