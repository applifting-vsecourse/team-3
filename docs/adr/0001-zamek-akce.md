# 0001 – Přihlášky, žádosti a úpravy akce serializuje zámek řádku akce

Stav: přijato (zapsáno zpětně, #594).

## Kontext

Kapacita je pravidlo napříč řádky: počet schválených přihlášek proti `maxParticipants` (a minimum, schvalování, čekací listina). Dva požadavky naráz, třeba dvě přihlášení na poslední místo nebo odhlášení a schválení téže žádosti, by oba přečetly stejný stav a oba zapsaly. Unikátní klíč (`eventId_userId`) hlídá jen duplicitu jedné dvojice, ne součet.

## Rozhodnutí

Každá operace, která z počtu nebo stavu přihlášek rozhoduje nebo ho mění, běží v transakci a první věc udělá `SELECT 1 FROM "event" WHERE "id" = … FOR UPDATE`. Týká se `join` a `joinWaitlist` (přes `readJoinStateLocked`), `leave`, `removeParticipant`, `decideRequests`, `updateEvent`, `replaceImage` a `createMessage` v `EventRepository`. Stejně tak zásahy superadmina, které mění stav akce: skrytí a obnovení akce, blokace organizátora, deaktivace skupiny a vrácení akcí po odblokování nebo obnovení skupiny (`restoreUnlessHeld`). Správce skupiny mění víc akcí naráz, když skupinu deaktivuje nebo předá (`GroupRepository.deactivateGroup`, `transferAdmin`). **Víc akcí se zamyká vždy v pořadí podle ID** (`lockEvents`), a to před hromadným `UPDATE`: ten si řádky zamyká v pořadí, v jakém je najde, a se zásahem na stejných akcích by se mohl navzájem zablokovat. Pravidlo se rozhoduje čistou funkcí (`decideJoin`, `decideRequests`, `decideWaitlist`, `decideUpdate`) nad stavem přečteným pod zámkem; funkce je bez databáze a testuje se jednotkově, zámek jen zaručuje, že stav, nad kterým rozhodla, platí do commitu.

U akce skupiny se před zámkem akce čte řádek členství s `FOR SHARE` (#266, #63): kdo se zrovna stává členem nebo je blokován, buď počká na přihlášení a pak je z akce stažen, nebo ho přihlášení uvidí. **Pořadí zámků je vždy členství, pak akce**, ať se dvě transakce nezamknou navzájem.

**Uvolněné místo se obsadí ve stejné transakci** (#79). Kdo místo uvolní (odhlášení, odebrání, odchod ze skupiny, smazání účtu, vyšší maximum), zavolá pod zámkem akce ještě `assignFreedPlaces`: to podle pořadí na čekací listině vybere, kdo místo dostane (`nextInLine`), smaže jeho řádek z listiny a zapíše přihlášku. Mezi uvolněním a obsazením tak akce nikdy není volná a dvě odhlášení naráz nemůžou přesunout stejného člověka dvakrát: druhé čeká na zámek a listinu čte až po prvním. Odchod ze skupiny a smazání účtu zamykají i akce, na které člověk jen čeká, aby tam místo nedostal ve chvíli, kdy odchází.

Členství čekajících se tu čte **bez zámku**. `FOR SHARE` po zámku akce by obrátilo pořadí výš a dvě transakce by se mohly zablokovat. Nevadí to: kdo ze skupiny právě odchází, toho odchod z akce stáhne hned, jak zámek dostane.

Přidělení zapisuje přihlášku za někoho jiného, a kontrola cizího klíče proto pod zámkem akce sáhne na jeho řádek uživatele. Smazání účtu drží na tom řádku jen `FOR NO KEY UPDATE`, dokud nemá zámky svých akcí, a anonymizuje ho až potom (ADR 0002).

## Důsledky

- Operace na téže akci se řadí za sebe; na různých akcích se neblokují. Zámek drží jen krátkou transakci, žádné volání ven (e-mail se plánuje až po commitu přes `NotificationService.notify`).
- Nová operace, která mění přihlášky nebo kapacitu, musí zámek vzít také a rozhodnout nad stavem přečteným po něm. Přečíst stav před transakcí a pak zapsat je přesně ta chyba, kterou zámek zavírá.
- Souběh se v CI zkouší dvakrát: jednotkové testy nad mockem Prismy hlídají pořadí zámku před čtením a test hlavního toku (#467, BE-4) na skutečné databázi pouští dva lidi naráz na poslední místo a dva správce naráz ze skupiny (ADR 0002).

## Zvažované jinak

- **Optimistický zámek / verze řádku:** při konfliktu opakovat. Víc kódu na každé volání a pro zápis na poslední místo stejně potřebuje serializaci.
- **Serializable izolace transakcí:** Postgres by konflikt odmítl chybou a opakovat by musela aplikace; zámek je jednodušší a čitelnější.
- **Počítadlo kapacity ve sloupci:** další údaj, který se může rozejít s přihláškami.
