# Upozornění k akcím (#177), zprávy organizátora (#176) a oznámení skupin (#194)

E-maily o tom, co se stalo s akcí nebo s něčí účastí (B-040, B-041), zprávy organizátora účastníkům (#176) a oznámení správce členům skupiny (#194). Služba, která změnu zapsala, po zápisu zavolá jedinou metodu:

```ts
this.notifications.notify({ type: 'event-cancelled', eventId });
```

`notify` se vrátí hned a nikdy nevyhodí chybu. Odesílání se naplánuje přes `setImmediate` a nečeká na něj doménová operace. Tím se nezaručuje pořadí vůči dokončení HTTP odpovědi. E-mail, který se nepodaří poslat, se zapíše do logu (id uživatele a druh chyby, nikdy adresa) a ostatní příjemci ho dostanou normálně. Chyba odeslání tedy nerozbije akci uživatele.

## Kdo co dostane

| Druh (`type`)           | Příjemci                                                                                                                                                                                                                                                                                                                   | Vyvolá ho                                                                                                                                                         |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `request-decided`       | žadatelé, kterým organizátor žádost schválil/zamítl; s `outcome: expired` žadatel, jehož žádost zůstala nevyřízená do začátku akce (#465)                                                                                                                                                                                  | `EventsService.decideRequests`; `ExpiredRequestService` (plánovač, viz níže)                                                                                      |
| `event-changed`         | schválení a čekající účastníci, ne organizátor                                                                                                                                                                                                                                                                             | `EventsService.updateEvent` (jen když se změnil termín, místo nebo cena; úroveň ne, #543)                                                                         |
| `event-cancelled`       | schválení a čekající účastníci, ne organizátor, a čekací listina, která se tím smaže (PO-08, review #550); s důvodem                                                                                                                                                                                                       | `EventsService.cancelEvent`                                                                                                                                       |
| `event-hidden`          | organizátor, s důvodem, i e-mailem; `event-hidden-participants`: schválení a čekající účastníci v centru i e-mailem, bez důvodu (#464, review #507); obnovení akce neposílá nic – záměr                                                                                                                                    | `EventModerationService.hideEvent` (superadmin akci deaktivoval)                                                                                                  |
| `request-received`      | organizátor; se zprávou žadatele (#175)                                                                                                                                                                                                                                                                                    | `EventsService.join` (žádost čeká na schválení)                                                                                                                   |
| `participant-joined`    | organizátor: v centru vždy, e-mailem jen když si u akce zapnul `emailOnJoin` (při založení i v úpravě)                                                                                                                                                                                                                     | `EventsService.join` (místo hned, akce bez schvalování, #86)                                                                                                      |
| `participant-left`      | organizátor                                                                                                                                                                                                                                                                                                                | `EventsService.leave` (odhlásil se schválený účastník); `GroupsService.leave` po odchodu ze skupiny, za každou akci jen pro členy, kde měl schválené místo (#266) |
| `place-freed`           | všichni na čekací listině akce, v centru i e-mailem; jen dokud je místo opravdu volné a akce nezačala; každému jednou za volné místo (viz níže, PO-08, #547)                                                                                                                                                               | `EventsService.leave` (odhlásil se schválený účastník), `EventsService.updateEvent` (vyšší nebo žádné maximum), `GroupsService.leave` (místo bývalého člena)      |
| `group-announcement`    | všichni aktivní členové skupiny, správci i autor                                                                                                                                                                                                                                                                           | `GroupsService.sendAnnouncement` (#194)                                                                                                                           |
| `event-message`         | schválení účastníci, ne organizátor                                                                                                                                                                                                                                                                                        | `EventsService.sendMessage` (#176)                                                                                                                                |
| `group-join-request`    | aktivní správci skupiny, ne žadatel; se zprávou žadatele                                                                                                                                                                                                                                                                   | `GroupsService.join` (žádost do uzavřené skupiny, #86)                                                                                                            |
| `group-request-decided` | žadatel, kterému správce žádost o vstup schválil/zamítl                                                                                                                                                                                                                                                                    | `GroupsService.approveRequest`, `rejectRequest` (#86)                                                                                                             |
| `friend-request`        | ten, koho žádám o přátelství (i při opakované žádosti)                                                                                                                                                                                                                                                                     | `FriendshipService.request` (#307, #86)                                                                                                                           |
| `friend-accepted`       | ten, kdo o přátelství požádal                                                                                                                                                                                                                                                                                              | `FriendshipService.request` (přijetí, #307, #86)                                                                                                                  |
| `friend-invite-joined`  | zvoucí, jednou za nového pozvaného: se žádostí o přátelství, která čeká na zvoucího, nebo bez ní („Teď ne“); místo samostatného `friend-request`; v centru se žádostí jako `friend_invite_joined_request`, které po vyřízení žádosti zmizí jako `friend_request` (#430), bez žádosti `friend_invite_joined`, které zůstane | `InviteService.accept` (#406, #554)                                                                                                                               |
| `event-rated`           | organizátor hodnocené akce; jen v centru, bez e-mailu (`message: null`)                                                                                                                                                                                                                                                    | `RatingService` (někdo ohodnotil akci, PO 26. 11.)                                                                                                                |
| `participant-rated`     | ohodnocení účastníci; jen v centru, bez e-mailu (`message: null`)                                                                                                                                                                                                                                                          | `RatingService` (organizátor ohodnotil účastníky, PO 26. 11.)                                                                                                     |

Oznámení skupiny není o akci: e-mail má předmět „{skupina}: {předmět}“, nadpis a text jsou slova správce (odstavce podle prázdných řádků) a tlačítko „Stránka skupiny“ (Figma E-01, typ 8).

Zpráva organizátora (#176) je jako oznámení skupiny jeho vlastními slovy: předmět „{akce}: {předmět}“, nadpis a text jsou slova organizátora a tlačítko „Detail akce“ (Figma E-01, typ 7). Dostanou ji jen schválení účastníci; čekající, zamítnutí, odebraní a odhlášení ne.

Nikdo nedostane e-mail o tom, co udělal sám, s výjimkou oznámení skupiny: Figma D-08 slibuje e-mail všem aktivním členům a autor tak vidí, co členům přišlo. Zablokovaní (`blockedAt`) a smazaní (`deletedAt`) uživatelé e-mail nedostanou. Organizátor se o stažení čekající žádosti nedozví: žádost mu jen zmizí ze seznamu.

## Uvolněné místo: jednou za volné místo, nikdy ne zmeškané (PO-08, review #550)

Čekací listina má u každého `notifiedAt`. Rozhodnutí z review #550 místo dřívějšího 30minutového cooldownu:

- `place-freed` pošle upozornění jen těm, kdo mají `notifiedAt` prázdné, a jen když je místo opravdu volné, akce je zveřejněná a nezačala. `claimWaitlist` to rozhoduje v jedné transakci: zamkne řádek akce `FOR SHARE`, znovu spočítá schválená místa a teprve když je místo volné, nastaví čekajícím `notifiedAt` (nárok). Přihlášení a schválení zamykají akci `FOR UPDATE`, takže buď počkají na nárok (a pak akci zaplní a nárok vynulují), nebo nárok počká na ně a uvidí akci plnou – pak nikoho neoznačí ani neupozorní. Víc míst uvolněných po sobě, i ve stejnou chvíli, je pro každého jedno upozornění.
- Jakmile je akce znovu plná (přihlášení nebo schválení vezme poslední místo, organizátor sníží maximum), `EventRepository` ve stejné transakci `notifiedAt` celé čekací listině vynuluje. Místo, o kterém se dozvěděli, je pryč, takže další uvolněné místo jim přijde znovu. Příklad: Tomáš dostane upozornění v 10:00, v 10:01 místo někdo obsadí, v 10:15 se uvolní další, Tomáš ho dostane.
- Nárok → doručení → ponechání. Když e-mail neodejde, nárok se tomu uživateli vrátí (`releaseWaitlistClaim`), když selže už příprava (i poskládání zprávy po nároku), vrátí se celý. Plánovač, který by to zkusil znovu, tu není: zopakuje to až další uvolněné místo. Upozornění v centru se samo za doručení nepočítá, rozhoduje e-mail.

Zrušení akce (`event-cancelled`) dostanou i čekající a čekací listina se při tom smaže, není na co čekat.

## Jak přidat další druh

1. Přidej variantu do `Notification` v `domain/notification.ts`.
2. V `NotificationService.audienceOf` řekni, kdo ji dostane.
3. V `domain/messages.ts` (`composeMessage`) řekni, co se v e-mailu píše. Druh jen do centra (bez e-mailu, jako hodnocení) vrátí z `prepare…` `message: null` a prázdné `recipients`, příjemce centra dá do `inAppRecipientIds`. Šablona `EventNotificationEmail` (`core/email/templates/`) se pro všechny druhy sdílí, mění se jen text.

Druh s vlastním předmětem a textem od autora (zpráva organizátora `event-message`, oznámení skupiny `group-announcement`) nejde přes `composeMessage`: vyřaď ho z `EventNotification`, v `NotificationService.deliver` ho pošli do vlastní metody `prepare…` (najde záznam a příjemce v repozitáři) a e-mail mu poskládej vlastní funkcí v `domain/messages.ts` (`composeEventMessage`, `composeAnnouncement`).

Texty jsou česky a tykáním; žádný text nepředpokládá pohlaví organizátora („žádost byla schválena“, ne „organizátor schválil“).

## Kam e-maily jdou

Přes sdílený `EmailService` jako ověřovací e-maily: Resend nebo SMTP, když jsou nastavené klíče (#165), jinak konzole (v produkci se do logu píše jen příjemce a předmět). Simulovaná schránka (#58) drží jen ověřovací e-mail, upozornění v ní nejsou. Centrum upozornění v aplikaci (zvonek) popisuje sekce níže.

## Centrum upozornění v aplikaci (#86, B-044)

Každá událost výše zapíše před odesláním e-mailů i upozornění do centra (tabulka `notification`): stejným příjemcům, se dvěma výjimkami: oznámení skupiny do centra nedostane jeho autor, pro něj to není novinka (e-mail dostane dál); a hodnocení (`event-rated`, `participant-rated`) jde jen do centra, e-mail nemá. Krátká zpráva je první řádek e-mailu (náhled), skládá ji `domain/in-app.ts`; proklik podle druhu určí `notificationPath` (správa akce pro organizátora, detail akce, stránka nebo správa skupiny, žádosti o přátelství, profil). Zpráva se ukládá hotová, pozdější přejmenování akce ji nezmění. Když se zápis do centra nepovede, zaloguje se a e-maily odejdou dál. Druhy, texty a otevřené otázky: [`docs/navrh-upozorneni.md`](../../../../../docs/navrh-upozorneni.md).

API (jen přihlášený, vždy jen vlastní upozornění: dotazy jsou omezené na uživatele ze session, cizí id vrátí 404 `NOTIFICATION_NOT_FOUND`, stejně jako neexistující):

| Endpoint                              | Co vrátí                                                                                                 |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `GET /api/notifications`              | 50 nejnovějších (`id`, `type`, `text`, `path`, `createdAt`, `readAt`) a `unreadCount` všech nepřečtených |
| `GET /api/notifications/unread-count` | `{ count }` pro číslo u zvonku                                                                           |
| `POST /api/notifications/:id/read`    | 204; přečtené už jednou zůstane se svým časem                                                            |
| `POST /api/notifications/read-all`    | `{ marked }`, kolik jich bylo nepřečtených                                                               |

Nový druh do centra: přidej hodnotu do `notification_type` (migrace) a `InAppType`, text do `domain/in-app.ts` a cestu do `notificationPath`.

## Výzva k hodnocení po akci (#65, B-043)

`RatingInvitationService` otevírá novou denní dávku ve **21:00 v Europe/Prague**. Plánovač běží každých 15 minut a jednou po startu: mezilehlé běhy opakují neúspěšná odeslání a dohánějí výpadek, neposílají výzvy pro akce z další denní dávky. Akce končící po 21:00 a akce bez `endsAt` (skončí až koncem pražského dne) přijdou na řadu další večer. Letní a zimní čas se řídí pražským kalendářem, ne časovým pásmem serveru.

Používá stejné podmínky jako hodnocení (#66): publikovaná, skončená akce s naplněným minimem a otevřenou lhůtou 14 kalendářních dní. Zrušené, skryté a smazané akce výzvu nedostanou. Při nasazení migrace jednou uloží čas aktivace. Po startu nebo výpadku se zpracují jen akce skončené od aktivace a nejvýš před 48 hodinami. Lhůta pro samotné hodnocení zůstává 14 kalendářních dní; e-mail uvádí její přesný konec.

- Schválení účastníci dostanou E-01 typ 11 „Jak se povedla akce {akce}?“, odkaz `/akce/:id/hodnoceni`. Docházka ani současné členství ve skupině nejsou podmínkou. Výzva se přeskočí, pokud účastník už hodnotil, včetně hodnocení odstraněného moderací.
- Zakladatel akce (`organizerUserId`, také u akce skupiny) dostane E-01 typ 12 „Ohodnoť účastníky: {akce}“, odkaz `/akce/:id/hodnoceni-ucastniku`. Potřebuje alespoň jednoho schváleného účastníka kromě sebe, jehož hodnocení ještě neexistuje. Organizátor přihlášený na vlastní akci dostane jen tuto variantu.
- Zablokovaným a smazaným uživatelům se nepíše. Před každým odesláním se znovu načte stav akce, účast a aktuální adresa příjemce.

`NotificationLog` má jedinečný klíč `rating-invitation:<role>:<eventId>:<userId>`. `sentAt = null` znamená čekající odeslání; vyplní se až po úspěšném návratu transportu. Atomický podmíněný zápis přidělí práci jednomu běhu i při více instancích backendu. Rezervace atomicky spotřebuje jeden ze tří pokusů. Chyba transportu uvolní rezervaci pro další pokus, pokud limit ještě nebyl dosažen a nezastaví ostatní příjemce. Po pádu procesu rezervace vyprší za hodinu. Původní záznamy migrace zachová jako odeslané.

Transport a zápis do databáze nemají společnou transakci: pád po přijetí zprávy SMTP/Resend, ale před uložením `sentAt`, může po vypršení rezervace vést k duplicitě. Totéž platí při nejednoznačné chybě transportu nebo při odesílání delším než hodinu. Evidence brání opakování již potvrzených odeslání; neslibuje přesně jedno doručení do schránky. Logy obsahují pouze interní ID, ne e-mailové adresy ani chybové zprávy poskytovatele.

Testy pokrývají příjemce a výběr denní dávky s pevným časem, obě změny času, půlnoc a lhůtu hodnocení, zrušení během dávky, selhání transportu/databáze, souběh běhů a obnovu po restartu. Připomínky před akcí popisuje další sekce.

## Připomínky před akcí (#405, B-043)

`EventReminderService` běží stejným plánovačem jako výzva k hodnocení (každých 15 minut a jednou po startu) a používá stejný `NotificationLog`, rezervace a nejvýš tři pokusy (`repositories/notification-log.ts`, sdílené s výzvou k hodnocení). Kdo co dostane, rozhoduje čistá funkce `eventReminders` v `domain/event-reminder.ts`:

| Druh (`type` v logu)           | Příjemce                                         | Kdy                        | Podmínka                                  |
| ------------------------------ | ------------------------------------------------ | -------------------------- | ----------------------------------------- |
| `event-reminder-participant`   | schválení účastníci, ne organizátor              | 24 až 20 h před `startsAt` | –                                         |
| `event-reminder-organizer-48h` | zakladatel akce (`organizerUserId`, i u skupiny) | 48 až 44 h před `startsAt` | schválených je méně než `minParticipants` |
| `event-reminder-organizer-24h` | zakladatel akce                                  | 24 až 20 h před `startsAt` | schválených je méně než `minParticipants` |

E-mail je splatný od své chvíle (24 nebo 48 h před začátkem) ještě 4 hodiny: to pokryje interval plánovače, opakování po chybě a krátký výpadek, ale připomínka nepřijde o půl dne později. Akce založená nebo přesunutá až po okně připomínku nedostane. Po nasazení dostanou připomínku akce, jejichž okno právě běží; starší okna se nedohánějí.

- **Účastník:** předmět „Zítra: {akce}“ (podle pražského kalendáře, u akce brzy po půlnoci „Dnes: …“), termín, místo a tlačítko „Zobrazit akci“ na detail akce. Organizátor přihlášený na vlastní akci dostane jen přehled.
- **Organizátor:** „Do minima chybí 1 člověk / 2 lidé / 5 lidí“, obsazenost „2 z minima 4“, tlačítko „Sdílet odkaz“ na detail akce (tam je sdílení a odkaz jde zkopírovat i z e-mailu) a odkaz „Zrušit akci“ na detail akce (Upravit a Zrušit jsou v panelu akcí detailu, #557). Při naplněném minimu nepřijde. S `PREMIUM_ENABLED=true` má navíc odkaz „Topovat akci“ (#69) na detail akce s otevřeným dialogem topování (`/akce/:id?topovat=1`), jen když by akci šlo topovat (`toppingRefusal` z modulu `premium`: veřejná, ještě netopovaná); bez tarifů ho nemá.
- Maximum se nepoužívá (může být nepovinné, #425). Obsazenost počítá všechny schválené účasti jako `computeCapacity`.
- Jen publikované akce, které ještě nezačaly; zrušené, skryté a smazané nic nedostanou. Zablokovaným, smazaným a uživatelům s neověřeným e-mailem se nepíše (do minima se ale počítají). Nastavení e-mailů ani odhlášení z nich aplikace zatím nemá.
- Klíč v logu je `event-reminder:<druh>:<eventId>:<userId>:<startsAt>`: každý e-mail odejde jednou i přes restarty a víc instancí, ale přesunutá akce připomene nový termín. Po rezervaci se akce načte znovu; zrušení, přesun, naplnění minima nebo zablokování během dávky e-mail zastaví.

Omezení evidence (žádná společná transakce s transportem) platí stejně jako u výzvy k hodnocení. Do centra upozornění se připomínky nezapisují, jsou jen e-mailem.

Otevřené otázky: má organizátor dostat i připomínku účastníka, když je přihlášený na vlastní akci? Má připomínka účastníkovi zmínit, že do minima ještě chybí lidé?

## Nevyřízená žádost po začátku akce (#465)

Žádost, kterou organizátor nevyřídil do začátku akce, už vyřídit nejde (`EVENT_STARTED`). `ExpiredRequestService` běží stejným plánovačem jako výzva k hodnocení a připomínky (každých 15 minut a jednou po startu) a hledá čekající žádosti (`pending`) u publikovaných akcí, které začaly **za posledních 24 hodin** (`EXPIRED_REQUEST_LOOKBACK_MS`): to pokryje restart nebo výpadek, ale po nasazení nepřijde upozornění ke starým akcím.

Žadatel dostane `request-decided` s `outcome: 'expired'`: upozornění v centru (`request_expired`, odkaz na detail akce) a e-mail „Žádost o účast už vyřídit nejde: {akce}“. Zablokovaným a smazaným se nepíše.

Jednou na žadatele a akci to hlídá stejný `NotificationLog` jako výše, klíč `request-expired:<eventId>:<userId>`: rezervace před odesláním, uvolnění při chybě (nejvýš tři pokusy), po přijetí e-mailu zůstane jako odeslané, takže to platí i přes restarty a víc instancí. Po rezervaci se znovu ověří, že žádost pořád čeká. Upozornění v centru se zapíše před e-mailem a při dalším pokusu se znovu nezapisuje, když už existuje. Omezení evidence (žádná společná transakce s transportem) platí stejně jako u výzvy k hodnocení.

V Moje › Akce se čekající žádost po začátku akce už neukazuje (`buildMyEventsWhere`).

## Omezení okamžitých upozornění

Okamžitá upozornění přes `NotificationService.notify` běží v paměti procesu: e-mail, který čeká při pádu nebo restartu backendu, se nedoručí a nezkouší se znovu. Evidence a opakování popsané výše se týkají výzvy k hodnocení, připomínek před akcí a nevyřízených žádostí; nejsou obecnou frontou pro všechny e-maily.
