# Administrace (#308)

První nástřel superadmina: část B-063; fronta nahlášení (B-062) je dole, od #542. Superadmin je uživatel s `role = admin` (zakládá ho seed, viz README v kořeni repa).

- `AdminGuard` (`shared/auth/guards/admin.guard.ts`) chrání všechny `/api/admin/*`: bez session 401, kdokoli jiný než superadmin (i zablokovaný superadmin) 403 `NOT_ADMIN`; jako `VerifiedUserGuard` (#107) 403 `AGE_CONFIRMATION_REQUIRED`, dokud nepotvrdí věk. Roli i věk čte z databáze, ne ze session.
- `POST /api/admin/events/:id/hide` `{ reason }`: deaktivace akce (`status = hidden`). Jen zveřejněná akce, i proběhlá; zrušená ne (409 `EVENT_CANCELLED`), deaktivovaná podruhé ne (409 `EVENT_ALREADY_HIDDEN`). Důvod je povinný: server ho ořízne a samé mezery odmítne (400 `Napiš důvod deaktivace.`, ve službě kód `REASON_REQUIRED`), max. 500 znaků se počítá po oříznutí (`REASON_TOO_LONG`), do historie (`ModerationAction` typu `hide_event`) jde oříznutý (review #380).
- `POST /api/admin/events/:id/unhide`: obnovení, akce je zase `published` a u jejího `hide_event` se vyplní `revertedAt` a `revertedById`. Jen deaktivovaná akce (jinak 409 `EVENT_NOT_HIDDEN`).

- `POST /api/admin/users/:id/block` `{ reason }` (PO 26. 11.): zablokování uživatele. Nastaví `blockedAt`, smaže jeho sessions (odhlásí ho všude), zapíše `block_user` s oříznutým důvodem. Sám sebe ani jiného superadmina ne (409 `CANNOT_BLOCK_SELF`, `CANNOT_BLOCK_ADMIN`), podruhé ne (409 `USER_ALREADY_BLOCKED`). Znovu se nepřihlásí: každé nové přihlášení (heslo, Google, odkaz z e-mailu) skončí 403 `USER_BLOCKED` (`refuseBlockedSessions` v BetterAuth, N-7), takže po smazání sessions nemá do přihlášené části přístup vůbec. Jeho profil je pro ostatní pryč. Jeho nadcházející publikované akce se ve stejné transakci **deaktivují** (QA-A025), každá pod svým zámkem a s vlastním `hide_event` s důvodem „Organizátor je zablokovaný: …“; kdo měl místo nebo žádost, dostane upozornění `event-hidden-participants` jako při ruční deaktivaci. Nerušíme je: zrušení posílá e-mail a vrátit nejde. Odblokování akce samo nevrátí, superadmin je obnoví ze Správy jednu po druhé.
- `POST /api/admin/users/:id/unblock`: odblokování, u `block_user` se vyplní `revertedAt` a `revertedById` (409 `USER_NOT_BLOCKED`).
- Deaktivované akce a zablokovaní uživatelé jsou ve Správě v záložce Akce a lidé pod svými filtry (#353, níže); dřívější `GET /api/admin/overview` ji nahradila.

Deaktivace skupiny (B-051) zruší i její nadcházející deaktivované akce, stejně jako zveřejněné a se stejným důvodem; zrušenou akci obnovit nejde (409 `EVENT_NOT_HIDDEN`), takže obnovení nikdy nezveřejní akci neaktivní skupiny (review #380).

Obojí běží pod zámkem řádku akce (jako přihlášení nebo úprava) a odpovídá 204. Deaktivace pošle organizátorovi upozornění a e-mail s důvodem, schváleným i čekajícím účastníkům bez důvodu (#464, [notification/README.md](../notification/README.md)); obnovení nic neposílá. Deaktivace není zrušení: zrušení (B-028) posílá e-mail účastníkům a vrátit nejde.

Deaktivovaná akce zmizí ze všech výpisů (`/akce`, mapa, úvodní stránka, Moje akce, profil, skupina, průměry hodnocení): ty berou jen `published` (a Moje akce i `cancelled`). Detail a všechno nad ním je pro každého kromě superadmina 404, i pro organizátora. Superadmin v detailu dostane i důvod deaktivace (`hiddenReason`, poslední nevrácený `hide_event`).

Úprava akce superadminem nemá vlastní endpoint: superadmin smí `PATCH /api/events/:id` a obrázek akce jako organizátor, se stejnými pravidly (ne zrušenou, ne po začátku). Do historie se zatím zapisuje jen deaktivace (typ zásahu pro úpravu chybí, rozhodnutí k #308).

## Nahlášení (#542, #67, B-062)

Nahlásit (`POST /api/reports`), kdo co smí nahlásit a co se ukládá popisuje [`modules/report/README.md`](../report/README.md). Tady je fronta superadmina.

- `GET /api/admin/reports`: `{ reports, openCount }` – nejvýš 100 otevřených nahlášení všech typů, nejstarší nahoře, s důvodem, poznámkou a nahlašujícím (jediné místo, kde je vidět); `openCount` je počet všech otevřených (review #545). U každého, co z cíle zbylo: `targetLabel` (název akce, jméno uživatele, název skupiny, u hodnocení název akce; `null`, když cíl zmizel – smazaná akce (`status = deleted`: detail je 404 i pro superadmina a vrátit nejde, takže fronta ji ukáže jako „už neexistuje“ bez odkazu, review #605), zrušený účet „Smazaný uživatel“ (review #545), smazané hodnocení) a `targetState`: `blocked` u zablokovaného uživatele (profil je pro něj 404, fronta ho ukáže jako „zablokovaný“ bez odkazu), `deactivated` u deaktivované akce nebo neaktivní skupiny (superadmin je otevře a může vrátit), jinak `active`. U hodnocení i `rating`: hvězdičky, současný text komentáře (`null` u samotných hvězdiček, fronta napíše „bez komentáře“), autor a hodnocený účastník (`{ id, name, isGone }`, `isGone` = zablokovaný nebo smazaný, profil bez odkazu), `isOnPublicProfile` (hodnocení účastníka z veřejné akce je na jeho veřejném profilu, fronta odkáže tam; jinak jen jméno a odkaz na akci, review #605) a akce. Text v `rating` je současný: autor ho může do konce lhůty hodnocení změnit (B-060). Proto `reported`: hvězdičky a komentář tak, jak byly při nahlášení (`{ stars, organizerStars, comment }`, i u smazaného hodnocení); `null` u ostatních cílů, nahlášení z doby před #67 a po zrušení účtu autora hodnocení. Fronta ukáže text jednou, a když se od nahlášení změnil, „Nahlášeno:“ a „Teď:“; u smazaného „Hodnocení už neexistuje“ a „Nahlášeno:“.
- `POST /api/admin/reports/:id/resolve`: vyřešeno (`status = resolved`, `resolvedAt`, `resolvedById`); podruhé 409 `REPORT_NOT_OPEN`. Pak může stejný člověk nahlásit totéž znovu.

Export dat a smazání účtu: viz [`modules/report/README.md`](../report/README.md#osobní-údaje).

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
