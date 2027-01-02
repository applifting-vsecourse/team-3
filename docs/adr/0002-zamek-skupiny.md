# 0002 – Změny členství a správy skupiny serializuje zámek řádku skupiny

Stav: přijato (zapsáno zpětně, #594: BE-1).

## Kontext

Pravidla skupiny jsou opět napříč řádky: skupina má vždycky aspoň jednoho aktivního správce (B-054), deaktivovaná skupina nemá nové akce ani fotku, předání správy mění dva řádky najednou. Kontrola „jsem poslední správce“ před transakcí neviděla druhého správce, který odcházel ve stejnou chvíli: oba viděli dva správce a oba odešli. Skupina zůstala bez správce.

## Rozhodnutí

Operace, jejichž výsledek závisí na tom, kdo ve skupině zrovna je a v jakém stavu skupina je, vezmou na začátku transakce `SELECT 1 FROM "group" WHERE "id" = … FOR UPDATE` a teprve pod ním čtou, co rozhodují. Platí pro `transferAdmin` (#466), `leaveGroup` (znovu spočítá ostatní aktivní správce, pro posledního vrátí `null` a nic nezapíše, služba odpoví `LAST_ADMIN`), `replaceImage`, `createAnnouncement` a pro vytvoření akce skupiny (`EventRepository.createEvent`): deaktivace skupiny mění tentýž řádek, takže se s nimi nepřekrývá, a buď se akce založí dřív a deaktivace ji zruší, nebo se nezapíše nic.

Kontrola ve službě před voláním zůstává jako rychlá odpověď. **Rozhoduje kontrola pod zámkem.**

## Důsledky

- Smazání účtu (ADR 0004) bere zámky skupin, kde je uživatel aktivním správcem, v pořadí podle id a před smazáním znovu počítá správce. Skupinu, kterou by nechal bez správce, služba deaktivuje a smazání zopakuje.
- Pořadí zámků: nejdřív řádek uživatele (smazání účtu, `FOR NO KEY UPDATE`: obyčejný `FOR UPDATE` by blokoval kontrolu cizího klíče u akce nebo oznámení vloženého pod zámkem skupiny, která čeká na to samé smazání, a vzniklo by uváznutí; anonymizace řádku mění unikátní e-mail a uživatelské jméno, takže bere stejně silný zámek a jde až po všech zámcích skupin a akcí), pak skupiny podle id, a u akcí skupiny členství před akcí (ADR 0001). Nová operace s víc zámky je bere ve stejném pořadí.
- Moderace bere zámky obráceně, skupinu před uživatelem (`modules/admin/repositories/event-holds.ts`: odblokování uživatele a obnovení skupiny). Se smazáním účtu se nepotká: zablokovaný uživatel nemá přihlášení, takže si účet smazat nemůže, a smazání zamyká jen aktivní skupiny, kdežto obnovení jen skrytou. Nová operace, která zamyká uživatele i skupinu, musí jedno z pořadí vybrat a zdůvodnit, proč se s tím druhým nepotká, jinak hrozí uváznutí (Postgres jeden z požadavků ukončí chybou).
- Zámek skupiny je hrubší než řádek členství: změny členství téže skupiny se řadí za sebe. Skupiny mají desítky členů a operace jsou krátké, takže to nevadí.

## Zvažované jinak

- **Omezení v databázi** (trigger nebo omezení „aspoň jeden správce“): Prisma ho neumí zapsat do schématu a kontrola by žila mimo kód, který ji testuje.
- **Jen unikátní klíče a `updateMany` s podmínkou:** chrání jeden řádek (třeba povýšení člena), ne pravidlo „zůstane aspoň jeden“ nad několika.
