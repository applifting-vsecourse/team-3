# 0004 – Smazání účtu anonymizuje řádek uživatele, nemaže ho

Stav: přijato (zapsáno zpětně, #594).

## Kontext

GDPR čl. 17 chce, aby člověk šel smazat. Proběhlé akce, hodnocení, zprávy a platby ale patří i ostatním (účastníci a organizátoři na nich stavějí hodnocení, platby jsou účetní záznam) a nesou cizí klíč na uživatele. `onDelete: Restrict` u pořádaných akcí a plateb smazání řádku vůbec nedovolí.

## Rozhodnutí

`AccountRepository.deleteAccount` v **jedné transakci** řádek uživatele **anonymizuje** (`anonymizedAccount`: jméno a přezdívka „Smazaný uživatel“, e-mail `deleted-<id>@deleted.invalid` a původní adresa je volná pro novou registraci, bez bia, fotky, lokality a uživatelského jména, `deletedAt`) a smaže všechno, co je jen jeho: sessions a přihlašovací účty, členství, přátelství, zájmy, uložené akce, místa na čekací listině, vlastní upozornění i cizí upozornění, která ho jmenují, stopy v Najdi parťáka, log plánovaných e-mailů, propagace a topování jeho akcí, placený tarif. Místa a žádosti na nezačatých akcích se stáhnou. Proběhlé účasti, hodnocení, zprávy a platby zůstanou pod jménem „Smazaný uživatel“.

Pořadí kroků v `AccountService.delete` je takové, aby selhání uprostřed nechalo účet, který jde smazat znovu, a nikdy smazaný účet s živými akcemi: nejdřív deaktivace skupin, které spravuje sám (ADR 0002), pak zrušení jeho nadcházejících akcí s upozorněním účastníkům, nakonec transakce. Řádek uživatele se zamyká jako první, takže dvě smazání naráz zapíší jedno.

Smazaný účet je v aplikaci neviditelný: veřejný profil dá 404, seznamy ho vynechávají (`deletedAt`), Najdi parťáka ho nenabízí.

## Důsledky

- **Pravidlo pro nová data:** každá nová tabulka nebo sloupec s odkazem na uživatele patří do exportu (`domain/account-export.ts`) i do mazání (`deleteAccount`), včetně testů (`modules/account/README.md`). Kaskádové `onDelete: Cascade` se **nespustí**, protože řádek zůstává. Hlídá to `modules/account/repositories/account-data.spec.ts`: čte `schema.prisma` a selže u každé tabulky s odkazem na uživatele, u které chybí rozhodnutí smazat, nebo nechat (#594: BE-2).
- Upozornění zapsaná před přidáním `actorId` ho nemají a smazání je podle něj nenajde.
- Anonymizace není pseudonymizace pro další zpracování: z ponechaných řádků nejde poznat člověka, ale statistiky akcí a hodnocení zůstávají.

## Zvažované jinak

- **Skutečné smazání řádku:** rozbije hodnocení a historii ostatních, nebo by ji muselo kaskádou smazat s ním.
- **Měkké smazání bez anonymizace:** člověk by zůstal v databázi se jménem a e-mailem, což je opak smazání.
