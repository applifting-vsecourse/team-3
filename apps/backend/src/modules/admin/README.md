# Administrace (#308)

První nástřel superadmina: část B-063; fronta nahlášení (B-062) je dole, od #542. Superadmin je uživatel s `role = admin` (zakládá ho seed, viz README v kořeni repa).

- `AdminGuard` (`shared/auth/guards/admin.guard.ts`) chrání všechny `/api/admin/*`: bez session 401, kdokoli jiný než superadmin (i zablokovaný superadmin) 403 `NOT_ADMIN`; jako `VerifiedUserGuard` (#107) 403 `AGE_CONFIRMATION_REQUIRED`, dokud nepotvrdí věk. Roli i věk čte z databáze, ne ze session.
- `POST /api/admin/events/:id/hide` `{ reason }`: deaktivace akce (`status = hidden`). Jen zveřejněná akce, i proběhlá; zrušená ne (409 `EVENT_CANCELLED`), deaktivovaná podruhé ne (409 `EVENT_ALREADY_HIDDEN`). Důvod je povinný: server ho ořízne a samé mezery odmítne (400 `Napiš důvod deaktivace.`, ve službě kód `REASON_REQUIRED`), max. 500 znaků se počítá po oříznutí (`REASON_TOO_LONG`), do historie (`ModerationAction` typu `hide_event`) jde oříznutý (review #380). Ve stejné transakci vyřídí všechna otevřená nahlášení akce (`resolved`, kdo a kdy, #71).
- `POST /api/admin/events/:id/unhide`: obnovení, akce je zase `published` a u jejího `hide_event` se vyplní `revertedAt` a `revertedById`. Jen deaktivovaná akce (jinak 409 `EVENT_NOT_HIDDEN`).

- `GET /api/admin/users/:id/block-preview` (#71, Figma S-02b „Co se stane“): `{ name, upcomingEvents, signedUp, groups: [{ id, name, members }], openReports }` – nadcházející zveřejněné akce, které pořádá, kolik lidí je na nich přihlášených nebo čeká (ty zrušení obešle), aktivní skupiny, které spravuje, a kolik otevřených nahlášení blokace vyřídí.
- `POST /api/admin/users/:id/block` `{ reason, reasonKind, upcoming }` (PO 26. 11., #71): zablokování uživatele. `reasonKind`: `spam`, `dangerous`, `repeated`, `other` (volba v dialogu), `reason` text k ní. Nastaví `blockedAt`, smaže jeho sessions (odhlásí ho všude), zapíše `block_user` s oříznutým důvodem a jeho druhem a vyřídí otevřená nahlášení profilu i všeho, za co odpovídá: jeho akcí, skupin, které spravuje, a hodnocení, která napsal (Figma S-02ud „…nebo blokací vyřídíš všechna“; stejně jako je počítá Akce a lidé). Zablokovaný dostane e-mail s důvodem (když se nepovede odeslat, blokace platí a chyba se zaloguje). Jeho nadcházející akce podle `upcoming` (návrh Adely schválený PO): `cancel` – zruší se stejně jako při smazání účtu, přihlášení dostanou e-mail s důvodem „Akci zrušil správce HobbyHubu.“ a s odblokováním se nevrátí; `deactivate` – zveřejněné se v téže transakci skryjí bez e-mailu, každá s vlastním `hide_event` pod blokací (`parentId`), a s odblokováním se vrátí. Sám sebe ani jiného superadmina ne (409 `CANNOT_BLOCK_SELF`, `CANNOT_BLOCK_ADMIN`), podruhé ne (409 `USER_ALREADY_BLOCKED`). Znovu se nepřihlásí: každé nové přihlášení (heslo, Google, odkaz z e-mailu) skončí 403 `USER_BLOCKED` (`refuseBlockedSessions` v BetterAuth, N-7), takže po smazání sessions nemá do přihlášené části přístup vůbec. Jeho profil je pro ostatní pryč.
- `POST /api/admin/ratings/:kind/:id/delete` `{ reason }` (#71): smazání nahlášeného hodnocení, `kind` je `rating` (účastník hodnotí akci) nebo `participant_rating` (organizátor hodnotí účastníka). Nastaví `deletedAt` (výpisy i průměry ho vynechají), zapíše `delete_rating` s důvodem a vyřídí nahlášení hodnocení; podruhé 409 `RATING_ALREADY_DELETED`. Autorovi nic nepřijde.
- `POST /api/admin/users/:id/unblock`: odblokování, u `block_user` se vyplní `revertedAt` a `revertedById` (409 `USER_NOT_BLOCKED`). Akce, které blokace jen deaktivovala a které jsou pořád skryté, se znovu zveřejní a jejich `hide_event` se označí jako vrácené (#71); zrušené zůstanou zrušené.
- Deaktivované akce a zablokovaní uživatelé jsou ve Správě v záložce Akce a lidé pod svými filtry (#353, níže); dřívější `GET /api/admin/overview` ji nahradila.

## Deaktivace skupiny (#71)

Rozhodnutí týmu 7. 12., nad rámec návrhu Adely (v #353 deaktivace skupiny superadminem chyběla). Je to něco jiného než deaktivace správcem skupiny (B-051): ta je natrvalo a nadcházející akce ruší, tahle jde vrátit.

- `POST /api/admin/groups/:id/hide` `{ reason }`: skupina dostane `status = hidden` a `deactivatedAt`. Jen aktivní skupina (409 `GROUP_INACTIVE` u deaktivované správcem, `GROUP_ALREADY_HIDDEN` podruhé). Důvod jako u akce (povinný, oříznutý, max. 500). V téže transakci zapíše `hide_group`, skryje nadcházející zveřejněné akce skupiny, každou s vlastním `hide_event` pod zásahem (`parentId`, jako „Jen deaktivovat“ u blokace), a vyřídí otevřená nahlášení skupiny i těch akcí. Aktivní správci skupiny dostanou e-mail s důvodem (když se nepovede odeslat, deaktivace platí); členové nic. Čekající žádosti zůstanou a s vrácením zase čekají.
- `POST /api/admin/groups/:id/unhide`: skupina je zase `active`, `hide_group` a `hide_event` pod ní se označí jako vrácené a akce, které jsou pořád skryté, se znovu zveřejní (409 `GROUP_NOT_HIDDEN`). Nikomu nic nepošle. Totéž dělá „Vrátit“ v historii.
- Skrytá skupina zmizí ze všech seznamů (katalog, úvodní stránka, Moje skupiny berou jen `active`), `GET /api/groups/:id` a vše nad ním je 404 pro každého kromě superadmina. V Akce a lidé je pod filtrem „Neaktivní“ se štítkem „Deaktivovaná“.

Deaktivace skupiny správcem (B-051) zruší i její nadcházející deaktivované akce, stejně jako zveřejněné a se stejným důvodem; zrušenou akci obnovit nejde (409 `EVENT_NOT_HIDDEN`), takže obnovení nikdy nezveřejní akci neaktivní skupiny (review #380).

Obojí běží pod zámkem řádku akce (jako přihlášení nebo úprava) a odpovídá 204. Deaktivace pošle organizátorovi upozornění a e-mail s důvodem, schváleným i čekajícím účastníkům bez důvodu (#464, [notification/README.md](../notification/README.md)); obnovení nic neposílá. Deaktivace není zrušení: zrušení (B-028) posílá e-mail účastníkům a vrátit nejde.

Deaktivovaná akce zmizí ze všech výpisů (`/akce`, mapa, úvodní stránka, Moje akce, profil, skupina, průměry hodnocení): ty berou jen `published` (a Moje akce i `cancelled`). Detail a všechno nad ním je pro každého kromě superadmina 404, i pro organizátora. Superadmin v detailu dostane i důvod deaktivace (`hiddenReason`, poslední nevrácený `hide_event`).

Úprava akce superadminem nemá vlastní endpoint: superadmin smí `PATCH /api/events/:id` a obrázek akce jako organizátor, se stejnými pravidly (ne zrušenou, ne po začátku). Do historie se zatím zapisuje jen deaktivace (typ zásahu pro úpravu chybí, rozhodnutí k #308).

## Nahlášení (#542, #67, B-062)

Nahlásit (`POST /api/reports`), kdo co smí nahlásit a co se ukládá popisuje [`modules/report/README.md`](../report/README.md). Tady je fronta superadmina.

- `GET /api/admin/reports?status=&type=&sort=&page=` (#71): fronta po cílech, ne po jednotlivých nahlášeních, 20 cílů na stránku. `status`: `open` (výchozí), `resolved`, `rejected`; `type`: `all`, `event`, `group`, `user`, `rating` (obě tabulky hodnocení); `sort`: `oldest` (nejdéle čekající nahoře, výchozí), `newest`, `most` (nejvíc nahlášení). Filtr a pořadí staví čisté funkce v `domain/report-queue.ts`. Každý cíl má všechna nahlášení daného stavu (důvod, poznámka, nahlašující – jediné místo, kde je vidět – a u hodnocení `reported`, text tak, jak byl při nahlášení), `reasons` s počty, `oldestAt`, u vyřízených a zamítnutých `closed` (kdy a kdo), co z cíle zbylo, `context` (u akce termín, lokalita a obsazenost, u skupiny počet členů, u uživatele od kdy má účet), `responsible` (koho by „Zablokovat …“ zablokovalo: organizátor, zakládající správce, autor hodnocení, nahlášený uživatel; `null`, když už je zablokovaný nebo pryč), `otherOpen` (otevřená nahlášení jeho profilu, jeho dalších akcí a skupin) a `earlier` (poslední zásah na cíl, jinak blokace té osoby). `counts` jsou počty nahlášení podle stavu se stejným typem, `open` počty otevřených všech typů pro podnadpis pásu.
  Co z cíle zbylo: `targetLabel` (název akce, jméno uživatele, název skupiny, u hodnocení název akce; `null`, když cíl zmizel – smazaná akce (detail je 404 i pro superadmina a vrátit nejde, review #605), zrušený účet „Smazaný uživatel“ (review #545), smazané hodnocení) a `targetState`: `blocked` u zablokovaného uživatele, `deactivated` u deaktivované akce nebo neaktivní skupiny, jinak `active`. U hodnocení `rating`: hvězdičky, současný text, autor a hodnocený účastník (`{ id, name, isGone }`), `isOnPublicProfile` (review #605) a akce. Text v `rating` je současný (autor ho může do konce lhůty změnit, B-060), proto u každého nahlášení `reported`.
- `POST /api/admin/reports/dismiss` `{ targets: [{ targetType, targetId }], reason? }` (1–100 cílů, #71): „Zamítnout nahlášení“ i hromadné „Zamítnout vybrané“. Všechna otevřená nahlášení cílů jsou `rejected` s tím, kdo a kdy; vrací `{ dismissed }`. Každý cíl, kterému něco zavřelo, dostane v historii řádek `dismiss_reports` s nepovinným důvodem (prázdný = bez důvodu) a počtem nahlášení; vrátit nejde. „Dřív: …“ ve frontě zamítnutí nepočítá. Zásah (deaktivace, blokace, smazání hodnocení) je vyřídí sám jako `resolved`, kdekoli se udělá. Pak může stejný člověk nahlásit totéž znovu.

Export dat a smazání účtu: viz [`modules/report/README.md`](../report/README.md#osobní-údaje).

## Historie zásahů (#71, B-063, Figma S-01h)

- Každý zásah má `reportCount`: kolik otevřených nahlášení vyřídil (u blokace všechna, na profil i na to, co pořádá, spravuje nebo napsal(a)).
- `GET /api/admin/actions?filter&period&q&page`: 20 na stránku, nejnovější nahoře. `filter`: `all`, `event`, `group`, `user`, `rating` (obě hodnocení), `dismissed`, `reverted`; `period`: `all`, `7d`, `30d`, `90d`; `q` hledá v důvodu, jménu správce a názvu cíle (akce, člověk, skupina, jméno u hodnocení). Řádek má cíl s názvem (`target.label`, u hodnocení „autor · k akci X“, `target.eventId` pro odkaz), důvod, `reportCount`, stav (`revertedAt`, `revertedBy`) a `canRevert` – jen když jde zásah vrátit a cíl je pořád ve stavu, v jakém ho zásah nechal (akce skrytá, uživatel zablokovaný, hodnocení smazané; ne po pozdějším zrušení akce nebo smazání účtu). Akce deaktivované s blokací („Jen deaktivovat“, `parentId`) vlastní řádek nemají, vrátí se s odblokováním.
- Akce skryté s deaktivací skupiny (`hide_event` pod `hide_group`) vlastní řádek nemají, vrátí se se skupinou.
- `GET /api/admin/actions/export?filter&period&q`: totéž jako CSV (nejvýš 5000 řádků), středníky a BOM pro Excel, časy v pražském čase.
- `POST /api/admin/actions/:id/revert` (204): blokace → odblokování (jako `unblock`), deaktivace → znovu zveřejnit (jako `unhide`), deaktivace skupiny → zase aktivní (jako `groups/:id/unhide`), smazané hodnocení → zpátky (`deletedAt` null, zásah `revertedAt`). 409 `ALREADY_REVERTED`, `NOT_REVERTIBLE` (zamítnutí, smazaná akce, deaktivace patřící k blokaci) nebo odmítnutí odblokování / zveřejnění, 404 bez zásahu.

## Statistiky (#353, Figma S-03)

`GET /api/admin/stats`: celá záložka jednou odpovědí (`AdminStatsRepository`, čisté funkce v `domain/admin-stats.ts`). „Akce“ jsou všechny kromě smazaných; týden je pondělí až neděle v pražském čase, „za 7 / 30 dní“ posledních 7 / 30 × 24 h.

- `openReports`: počet otevřených nahlášení, na kolika cílech a kdy přišlo nejstarší.
- `eventsThisWeek`: zveřejněné akce, které začínají tento týden, a minulý týden (pro „+12 % proti minulému týdnu“).
- `newEvents`: akce založené za 7 dní; `organizers` jsou různí organizátoři akcí bez skupiny, `groups` různé skupiny (akce skupiny se počítá skupině, ne správci, který ji založil).
- `newUsers`: noví za 7 dní, všichni nesmazaní, z nich zablokovaní.
- `resolution`: nahlášení uzavřená (vyřízená i zamítnutá) za 30 dní: průměr hodin od nahlášení k rozhodnutí, kolik jich bylo a kolik do 48 h („Vyřízeno do 2 dnů“).
- `weekly`: akce založené v každém z posledních 8 týdnů (i tento, zatím), od nejstaršího; `activities` a `places`: pět nejčastějších aktivit a měst akcí založených za 30 dní (městská část se počítá městu).
- `decisions`: zásahy za 30 dní bez těch pod jiným (`parentId`), podle druhu (deaktivace akce i skupiny, blokace, zamítnutí, smazaná hodnocení) a kolik z nich je vrácených; `lastAction`: nejnovější řádek historie, jak ho ukazuje historie.

## Akce a lidé (#353)

Záložka Správy podle návrhu Adely (schválil PO): všechny akce, skupiny a lidé, i deaktivovaní a zablokovaní, s tím, co potřebuje pozornost. Jen čte; zásahy mají své endpointy výše. Logika filtrů a stránkování je v `domain/directory.ts` (čisté funkce s testy), dotazy v `AdminDirectoryRepository`.

- `GET /api/admin/open-reports`: `{ openReports }` – počet otevřených nahlášení pro odznak u „Správa“ v liště a záložku Nahlášení. Lišta se ptá na každé stránce, proto jeden `count`, ne celý souhrn (review #353).
- `GET /api/admin/summary`: `{ events, groups, users }` – kolik akcí, skupin a lidí ukazuje přepínač Akce a lidé (se stejnými pravidly jako jejich seznamy).
- `GET /api/admin/events?filter=&q=&page=`: akce kromě smazaných, 20 na stránku. `filter`: `all`, `published`, `hidden`, `cancelled`, `reported` (otevřené nahlášení). `q` hledá v názvu, adrese, lokalitě a přezdívce i jménu organizátora. Pořadí: nahlášené nahoře, pak nejbližší termín (nadcházející od nejbližší, pak proběhlé od nejnovější). Každá akce má souhrn otevřených nahlášení (počet a důvody, `fraud` jako spam) a u deaktivované kdy a kdo; `counts` jsou počty pro všechny filtry se stejným hledáním.
- `GET /api/admin/events/:id`: panel akce – navíc adresa, organizátor (od kdy, kolik akcí a skupin, jeho další deaktivované akce), otevřená nahlášení s textem a nahlašujícím a historie zásahů na akci. Smazaná akce 404.
- `GET /api/admin/users?filter=&q=&page=`: účty kromě smazaných. `filter`: `all`, `active`, `blocked`, `reported`, `new` (posledních 7 dní). `reported` a pole `attention` počítají otevřená nahlášení na uživatele i na to, za co odpovídá: jeho akce, skupiny, které spravuje, a hodnocení, která napsal (hodnocení účastníka píše organizátor). Nahoře ti s nahlášením, pak nejnovější.
- `GET /api/admin/users/:id`: panel uživatele – co pořádá (akce od 30 dnů zpět) a spravuje, s počtem otevřených nahlášení, nahlášení profilu, počet odeslaných nahlášení a historie zásahů na něj i jeho akce a skupiny.
- `GET /api/admin/groups?filter=&q=&page=`: všechny skupiny, i neaktivní. `filter`: `all`, `active`, `inactive`, `reported`; `q` v názvu a lokalitě. Nahlášené nahoře, pak podle názvu.

Lidé jsou tu celým jménem jako ve frontě nahlášení: superadmin je jediný, kdo ho u všech vidí.
