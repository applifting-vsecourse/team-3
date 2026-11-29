# Účet: export dat a smazání (#64, B-080)

Všechny endpointy vyžadují session; vlastník se bere vždy ze session.

- `GET /api/me/account`: co by smazání udělalo – `hasPassword` (čím se potvrzuje), `confirmationPhrase`, `groupsRunAlone` (aktivní skupiny, kde je uživatel jediný aktivní správce) a `upcomingOrganizedCount`.
- `GET /api/me/export`: JSON ke stažení (`Content-Disposition: attachment`, GDPR čl. 20). Profil, způsoby přihlášení (bez tajemství), účasti i s hodnocením od organizátora, pořádané akce, členství, hodnocení daná (jako účastník akcím a organizátorům, jako organizátor účastníkům svých akcí – `participantRatingsGiven`) i přijatá jako organizátor, přátelství, upozornění, poslané zprávy a oznámení, platby, nahlášení, Najdi parťáka (viditelnost, koho jsem přeskočil – ne kdo mě –, kdy jsem poslal žádosti), pozvánka (kód, kdo mě pozval, kolik lidí jsem pozval) a odeslané plánované e-maily. Tiché odmítnutí žádosti, kterou jsem poslal, se v exportu ukáže jako `pending`, jako v aplikaci. Ostatní lidé jen jménem, nikdy e-mailem ani ID. Limit 10 za hodinu.
- `DELETE /api/me` (204): tělo `{ password }`, u účtu bez hesla (jen Google) `{ confirmation: "smazat účet" }` a session mladší než `freshAge` BetterAuthu (24 h), jinak 403 `REAUTHENTICATION_REQUIRED`. Heslo ověřuje BetterAuth (`auth.api.verifyPassword`). Chyby 400 `PASSWORD_REQUIRED`, `INVALID_PASSWORD`, `CONFIRMATION_MISMATCH`. Limit 5 pokusů za 15 minut.

Smazání v tomto pořadí (selhání v půlce nechá účet, který to může zkusit znovu, nikdy smazaný účet s živými akcemi):

1. Skupiny, které uživatel spravuje sám, se deaktivují stejně jako „Deaktivovat skupinu“, přes společné `GroupsService.deactivateAndNotify` (B-051: zruší jejich nadcházející akce, účastníkům přijde upozornění a e-mail, smažou čekající žádosti). Dialog je vyjmenuje předem s odkazem do správy skupiny, kde jde předat správcovství.
2. Jeho ostatní nadcházející akce se zruší s důvodem „Účet organizátora byl smazán.“ stejně jako „Zrušit akci“ (účastníci dostanou upozornění a e-mail); akce skrytá superadminem se zruší potichu. Jeho akce ve skupinách z kroku 1 jsou už zrušené, takže o nich nikdo nedostane upozornění dvakrát.
3. V jedné transakci: účet se anonymizuje (`name` = „Smazaný uživatel“, e-mail `deleted-<id>@deleted.invalid` – původní adresa je volná pro novou registraci –, bez bia, fotky, uživatelského jména, domovské lokality, viditelnost `nobody`, role `user`, `deletedAt`), místa a žádosti na nezačatých akcích se stáhnou (`withdrawn`), smažou se členství, přátelství a žádosti, záznamy Najdi parťáka (log žádostí o přátelství, „Teď ne“ oběma směry), zájmy, vlastní upozornění i upozornění ostatních, která ho jmenují (cíl `user`, nebo `actorId`: žádost o účast, přihlášení a odhlášení z akce, žádost o vstup do skupiny), log plánovaných e-mailů, sessions, účty přihlášení a jeho odkazy BetterAuth (řádky `verification` s hodnotou přesně jeho id: obnova hesla; ověření a změna e-mailu jsou podepsaný token bez řádku). Účet zmizí z Najdi parťáka (`partnerDiscoverable` = false) a odkaz pozvánky přestane fungovat (`inviteCode` = null); `invitedById` zůstává kvůli dennímu limitu zvoucího.
4. Organizátoři akcí, kde měl schválené místo, dostanou „participant-left“.

Řádek uživatele zůstává kvůli cizím klíčům (akce, hodnocení, platby): proběhlé účasti, hodnocení a zprávy ukazují „Smazaný uživatel“. Veřejný profil smazaného účtu je 404 a seznamy přátel ho vynechávají (`deletedAt`). Migrace `notification_actor` přidává `Notification.actorId`; upozornění zapsaná před ní ho nemají a smazání je podle něj nenajde.

## Pravidlo pro nová data

Každá nová tabulka nebo sloupec s `userId` (nebo jiným odkazem na uživatele) patří do exportu (`domain/account-export.ts` + `exportRows`) i do mazání (`deleteAccount` / `anonymizedAccount`), včetně testů. Otevřené PR, které taková data přidávají a musí to po sloučení doplnit: #549 uložené akce, #550 čekací listina, #553 nastavení e-mailů.
