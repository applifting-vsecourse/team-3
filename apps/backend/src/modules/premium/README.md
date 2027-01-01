# Tarify, simulovaná platba, topování a promování (#354, #69, #104)

Monetizace podle rozhodnutí PO z 29. 11. (komentáře k #354 a #69): tarif Plus obsahuje 3 topování měsíčně, další jde dokoupit jednotlivě i bez Plus, obojí stejnou simulovanou platbou. Skutečná platební brána není a nic se neplatí.

Celé je to za přepínačem `PREMIUM_ENABLED` (frontend `VITE_PREMIUM_ENABLED`, oba stejně). Vypnuté: API modulu je `404` (`PremiumEnabledGuard`), každý má `free`, akce nejde topovat a přehled organizátorovi (#405) nemá „Topovat akci“. Už topované akce se neuplatní: `isPromoted` je `false` a nic se nepředřazuje (jediné místo je `toPublicEvent` v `EventRepository`); data (`promotedUntil`, `Topping`) zůstanou a po zapnutí znovu platí. Lokálně je zapnuté v `.env.example`, staging viz [`docs/tarify-a-topovani.md`](../../../../../docs/tarify-a-topovani.md).

## Model

- `Subscription` (`subscription`): do kdy je Plus zaplacené (`validUntil`). Potvrzená platba `subscription` ho prodlouží o kalendářní měsíc, `subscription_year` o 12 kalendářních měsíců, od teď, nebo od konce běžícího období (zaplatit dřív o nic nepřijde).
- `Payment` (`payment`): `subscription` = měsíc Plus, `subscription_year` = rok Plus (produkt `plus_year`), `promotion` = jedno dokoupené topování (název zůstal z B-070), `event_promotion` = jedno dokoupené promování akce (#104). Jen částka (Kč), typ, stav (`pending` → `confirmed`) a případně `eventId`, akce, ze které platba vyšla. **Údaje z karty se nikdy neukládají ani nelogují**: DTO je ověří, doména je zkontroluje a zahodí.
- `Topping` (`topping`): jedno použité topování akce. `source` je `plan` (z měsíčních 3, `period` = pražský měsíc „2026-11“), `starter` (zdarma na začátek), nebo `purchased`. `startsAt`/`endsAt` je doba topování, `refundedAt` vrácení při zrušení akce.
- `User.starterMembersOnlyUsed`: kolik akcí jen pro členy účet založil zdarma, bez Plus. Jen roste (viz „Zdarma na začátek“).
- `Event.promotedUntil`: do kdy je akce nahoře. Akce je topovaná (`isPromoted`), když je zveřejněná, ještě nezačala a `promotedUntil` je v budoucnu ([`event/domain/promoted.ts`](../event/domain/promoted.ts)).

Zůstatek se nepočítá do sloupce, ale z řádků: z tarifu `3 − použitá topování tohoto měsíce` (jen s platným Plus), zdarma `3 − použitá zdarma` (za celou dobu účtu), dokoupená `potvrzené platby promotion − použitá dokoupená`. Vrácené (`refundedAt`) se nepočítají. Nevyužitá z tarifu se do dalšího měsíce nepřevádějí, zdarma a dokoupená nepropadají.

Topování z tarifu vrácené až v dalším měsíci (topováno 30. 11., akce zrušená 1. 12.) se připíše k měsíci, kdy se vrátilo: listopad už skončil, takže v prosinci je k dispozici o jedno víc (4). Počítá se to z řádků: topování z tarifu s jiným `period`, než je tento měsíc, a s `refundedAt` v tomto měsíci (`creditedFromPlanThisMonth`).

## Zdarma na začátek (#797, potvrzeno 31. 12. 2026)

Každý účet, i dřív založený, má jednou 3 topování, 1 promování a 3 akce skupiny jen pro členy. Počty jsou konstanty na jednom místě, [`domain/starter.ts`](domain/starter.ts), a frontend je bere z API. Nepropadají a nedoplňují se.

- **Topování a promování**: zdroj `starter`. Bere se po měsíčních z Plus (ty propadají) a před dokoupenými (ty stály peníze), `pickToppingSource`. Nic se účtu nepřipisuje, zůstatek je `počet − použitá zdarma`, takže ho mají i starší účty bez migrace dat. Zrušení akce vrátí běžící topování. Pravidlo pro vrácení promování jen do prvního upozornění řeší #791.
- **Akce jen pro členy**: `claimMembersOnlyEvent` ([`repositories/members-only-claim.ts`](repositories/members-only-claim.ts)) v transakci, která akci zakládá. S platným Plus projde a nic nepočítá, jinak zvýší `User.starterMembersOnlyUsed` podmíněným `UPDATE` (jen pod limitem); bez volné je `402 PLUS_REQUIRED` a akce se nezaloží. Dvě záložky tak limit nepřekročí.
- Při kontrole limitu se před skupinou zamkne zakladatel (`FOR NO KEY UPDATE`), stejně jako při mazání účtu ([ADR 0002](../../../../../docs/adr/0002-zamek-skupiny.md)). Opačné pořadí při moderaci se týká obnovení skryté skupiny a odblokování uživatele. Akci může založit jen přihlášený správce v aktivní skupině. Zůstatek se sníží až po kontrole skupiny.
- Pokud se od otevření okna změnil zdroj topování nebo promování (`expectedSource`) nebo vypršelo Plus u předvybraného „Jen pro členy“ (`requirePlusForMembersOnly`), API vrátí `409 CREDIT_SOURCE_CHANGED`. Nic se neodečte. Formulář obnoví stav a počká na nové potvrzení.
- Počet je na účtu, ne na akci: předání skupiny přepisuje organizátora akcí a zrušená akce se nevrací. Kopie akce je nová akce. Akce založené před zavedením a s Plus se nepočítají, po skončení Plus zbývá stejný počet jako před ním. S vypnutým `PREMIUM_ENABLED` limit není a nic se nepočítá.
- Nový účet po smazání starého začíná znovu od plného počtu: smazaný účet se anonymizuje a nejde poznat, že jde o téhož člověka.

## Promování akce (#104)

Jiná služba než topování. Topování dává akci nahoru v seznamech její lokality (`Event.promotedUntil`, „Topováno“). Promování ji ukáže lidem, kterým sedí, a jednou jim o ní řekne (US-15: „organizátor akce, které chybí lidé“, PO 16. 11.: „zobrazení relevantním uživatelům“). Pořadí v seznamech nemění. Obojí může běžet zároveň. Návrh kritérií je v #104, potvrdí ho PO.

- `EventPromotion` (`event_promotion`): jedno použité promování, `source` jako u topování (`plan`: 1 za pražský měsíc v Plus, `PLUS_PROMOTIONS_PER_MONTH`; `starter`: 1 zdarma na začátek; `purchased`: proti potvrzeným platbám `event_promotion`, cena `PRICES.promotion` 99 Kč). Trvá `PROMOTION_DAYS` (3), nejdéle do začátku akce. `notifiedAt` a `emailedAt` patří plánovači upozornění.
- Komu (`domain/promotion.ts`): kdo má aktivitu akce v zájmech v profilu a domovskou lokalitu do `PROMOTION_RADIUS_KM` (25 km, `distanceKm`). Nikdy organizátor, nikdo s účastí na akci (jde, čeká, zamítnutý, odhlášený) ani na čekací listině, nikdy zablokovaný nebo smazaný účet a nikdo, koho skupina akce zablokovala (#63). Blokování mezi uživateli aplikace nemá. Databáze hledá v obdélníku (`boxAround`), přesný kruh, pořadí od nejbližších a strop `PROMOTION_AUDIENCE_CAP` (200) dělá `pickPromotionAudience`. Pro úvodní stránku platí stejné pravidlo z druhé strany (`recommendedEventsWhere`, `isWithinPromotionRadius`).
- Úvodní stránka (`HomeService`): jen přihlášenému na stránce jeho domovské lokality a jen s `PREMIUM_ENABLED`. Promované akce jdou první do „Podle tvých zájmů“, co se tam nevejde, první do „Kousek od tebe“. Sekce nad nimi („Teď chybí jeden“, „Tady chybíš“, „Tento víkend“) je nedostanou, aby štítek „Promováno“ (`isRecommended`) vysvětloval, proč tam akce je.
- Upozornění (`notification/services/promotion-notification.service.ts`): plánovač hned po promování (`schedule`, po odpovědi), pak každých 15 minut a po startu. Upozornění `event_promoted` zapíše jednou, v jedné transakci se zámkem řádku promování a `notifiedAt`. E-maily posílá jen lidem se zapnutým „Promované akce v okolí“ (`emailRecommendations`), nejvýš jeden e-mail o promování za 7 dní (`promotionEmailDecision`, rozhoduje se pod zámkem uživatele nad `notification_log` typu `event-promoted`). Odeslání jde přes sdílený log (rezervace, nejvýš 3 pokusy). Nic se neposílá v požadavku organizátora.
- Kdo smí (`promotionRefusal`): jako topování (organizátor, zveřejněná veřejná akce, nezačala) a neběží jiné promování téže akce (`ALREADY_RECOMMENDED`). Topování nevadí.
- Zrušení akce nebo deaktivace skupiny vrátí běžící promování jako topování (`refundEventPromotions` v `repositories/topping-refund.ts`), ve stejné transakci a jen u zveřejněných akcí. Neodeslané e-maily už neodejdou, plánovač bere jen běžící promování zveřejněných akcí.
- API: `GET /api/events/:eventId/promotion` (dialog: `refusal`, `recommendedUntil`, `endsAtIfPromotedNow`, zůstatek), `POST /api/events/:eventId/promotion` (`402 NO_PROMOTIONS`, `403`, `404`, `409`). `POST /api/payments` bere `product: "promotion"`. `GET /api/premium/me` má `promotions`, `GET /api/plans` ceny a čísla promování.
- Přehled organizátorovi pod minimem 48 a 24 h předem (#405) má hlavní tlačítko „Promovat akci“ (`/akce/:id?propagovat=1`), když by promování šlo. Odkaz `?propagovat=1` pošle nepřihlášeného na přihlášení a zpět jako `?topovat=1`. Topování, promování i Plus se z dialogu platí přímo v něm (PO 7. 12.), dialog po zaplacení zůstane na své záložce.
- Export dat obsahuje `eventPromotions` a e-maily o promování v `emailsSent`, smazání účtu promování i log maže (README modulu `account`).

## Pravidla (čisté funkce, každá s testem)

- [`domain/plan.ts`](domain/plan.ts): ceny (`PRICES`: Plus 99 Kč/měsíc, Plus 990 Kč/rok — „2 měsíce zdarma“ jako roční tarify Spotify, Stravy a Duolinga, topování 49 Kč — vše návrh pro PO), produkt ↔ typ platby (`PAYMENT_TYPE_OF`, `productOf`), kolik měsíců Plus platba přidá (`plusMonthsOf`: 1, 12, jinak 0), `planOf`, pražský měsíc (`pragueMonthOf`, `startOfNextPragueMonth`), prodloužení Plus (`plusValidUntilAfterPayment`, 31. 1. + měsíc = konec února, 29. 2. + rok = 28. 2.), kdy se topování doplní (`nextRefillAt`: 1. den dalšího pražského měsíce, jen když Plus tehdy ještě platí).
- [`domain/topping.ts`](domain/topping.ts): topování trvá 3 dny a nejdéle do začátku akce (`toppingEndsAt`), zůstatek (`toppingBalance`), pořadí z tarifu, protože propadá, pak zdarma, pak dokoupené (`pickToppingSource`), a kdo smí topovat (`toppingRefusal`): jen organizátor (ne ostatní správci skupiny, topování platí jeden člověk ze svého tarifu), zveřejněná veřejná akce, která ještě nezačala a topovaná už není (`NOT_ORGANIZER`, `EVENT_NOT_PUBLISHED`, `EVENT_STARTED`, `EVENT_NOT_PUBLIC`, `ALREADY_PROMOTED`). Akce jen pro členy nebo neveřejná se v seznamech neukazuje, topování by jí nic nepřineslo. Po skončení topování jde akci topovat znovu.
- [`domain/card.ts`](domain/card.ts): simulovaná karta. Projde jen testovací karta Stripe `4242 4242 4242 4242`, `4000 0000 0000 0002` banka zamítne (`CARD_DECLINED`, 402), jakékoli jiné platné číslo je `TEST_CARD_ONLY` (400), aby nikdo do dema nezadával svou kartu. Dál Luhn, platnost `MM/RR` do konce měsíce, CVC 3–4 číslice.

## Souběh

Každá změna zůstatku běží v jedné transakci pod `pg_advisory_xact_lock(hashtext('premium:' + userId))` ([`repositories/premium.repository.ts`](repositories/premium.repository.ts)):

- **Topování** zamkne uživatele, pak řádek akce (`SELECT … FOR UPDATE`), znovu ověří pravidla, spočítá zůstatek, zapíše `Topping` a `promotedUntil`. Dvě záložky tak jedno topování neutratí dvakrát a akci netopnou dvakrát.
- **Potvrzení platby** je idempotentní: stav se mění jen z `pending` (`updateMany` s podmínkou), takže opakovaný požadavek (dvojklik, druhá záložka, ztracená odpověď) najde platbu potvrzenou, odpoví stejně a nic dalšího nedá. Plus se prodlouží ve stejné transakci.
- **E-mail „Platba proběhla“** (`domain/payment-email.ts`, šablona `EventNotificationEmail`): co se koupilo, částka, kdy a u Plus do kdy platí, s poznámkou, že platba byla simulovaná. Posílá ho `PremiumService.confirmPayment` až po commitu transakce a jen požadavek, který platbu převedl z `pending` (`confirmPayment` vrátil `confirmed`), takže opakované potvrzení druhý e-mail nepošle. Nepovedené odeslání platbu nezruší, jen zaloguje varování s id platby (bez adresy). Jde na adresu přihlášeného (`VerifiedUserGuard`, adresa je ověřená), bez „Nastavení e-mailů“: je to potvrzení transakce, ne upozornění. Údaje z karty v něm nikdy nejsou, služba je po ověření zahodí.
- **Zrušení akce** (`cancelPublishedEvents` v `event/repositories/cancel-events.ts`) v jedné transakci zruší akci, smaže `promotedUntil` a vrátí běžící topování (`refundEventToppings`). Topování, které už doběhlo, se nevrací. Stejnou funkcí ruší akce i deaktivace skupiny a blokace organizátora. Akce, kterou předtím skryl superadmin, se zruší bez vrácení (`cancelHiddenEvents`). Deaktivace akce superadminem topování nevrací ani nezastaví: po obnovení akce doběhne.

## API

Všechno za `PREMIUM_ENABLED`; uživatel je vždy ze session, cenu určuje server.

- `GET /api/plans` (veřejné): ceny (`prices.plus`, `prices.plus_year`, `prices.topping`, `prices.promotion`), 3 topování měsíčně, 3 dny, co je zdarma na začátek (`starterToppings`, `starterPromotions`, `starterMembersOnlyEvents`), denní limit žádostí o přátelství (free 20, plus 50).
- `GET /api/premium/me`: tarif, `plusValidUntil`, `toppings: { fromPlan, starter, purchased, total, refillsAt }`, stejně `promotions`, a `starterMembersOnlyLeft`, kolik akcí jen pro členy zbývá bez Plus (Můj profil, formulář akce skupiny).
- `POST /api/payments` `{ product: "plus" | "plus_year" | "topping" | "promotion", eventId? }`: čekající platba. `eventId` musí být akce přihlášeného organizátora (jinak `404 EVENT_NOT_FOUND`); platí se v dialogu na jejím detailu, který zůstane otevřený (PO 7. 12.).
- `GET /api/payments/:id`: vlastní platba (cizí je `404 PAYMENT_NOT_FOUND`).
- `POST /api/payments/:id/confirm` `{ cardNumber, expiry, cvc }`: zaplatit a poslat e-mail „Platba proběhla“ (jednou). `200` s platbou a novým stavem tarifu; `400` u chybné karty a `TEST_CARD_ONLY`, `402 CARD_DECLINED`. Zamítnutá platba zůstane `pending`, jde zkusit jinou kartou.
- `GET /api/events/:eventId/topping`: pro dialog: `refusal`, `promotedUntil`, `endsAtIfToppedNow`, zůstatek a tarif. Jen organizátor (`403 NOT_ORGANIZER`).
- `POST /api/events/:eventId/topping`: použije jedno topování. `402 NO_TOPPINGS` (dokoupit), `403`, `404`, `409` podle `toppingRefusal`.

Zápisy mají `VerifiedUserGuard` a `WriteThrottlerGuard`, čtení `AuthenticatedUserGuard`, `GET /api/plans` `PublicReadThrottlerGuard`.

## Kde se tarif projeví jinde

- **Seznamy**: topované akce jsou první v `/api/events` (i ty, které by limit seznamu odřízl, `withPromoted`) a v sekcích úvodní stránky (`buildHomeEventSections`, `isPromoting`), v každém řazení, ale jen v seznamu s místem: s lokalitou, okolím nebo výřezem mapy (`isPromotingList`), a na úvodní stránce s lokalitou. Celé Česko bez místa (v seznamu i na úvodní stránce), „Nejbližší akce“ prázdné lokality (#299) a náhradní sekce úvodní stránky (`isWidened`) zůstávají v pořadí podle data nebo vzdálenosti, jinak by topovaná akce 200 km daleko vytlačila akce za rohem (review #567). Proběhlé se netopují. Karta má štítek „Topováno“, mapa topovaný špendlík.
- **Najdi parťáka** (#473): `PremiumService.planOf` dává `FriendshipService` a `InviteService` skutečný tarif, Plus zvedne denní limit žádostí z 20 na 50.
- **Akce skupiny jen pro členy** (#354, sprint 5): s `PREMIUM_ENABLED` založí první 3 každý správce, další jen s Plus, jinak `402 PLUS_REQUIRED` (`EventRepository.createEvent`, viz „Zdarma na začátek“). Akce založené dřív zůstávají, veřejná akce skupiny je zdarma. Formulář počká na tarif (`useIsMembersOnlyLocked`) a bez Plus pod volbou ukáže, kolik jich zbývá. Když nezbývá žádná, volbu označí „· Plus“ a začíná na „Veřejná“, i kopie akce jen pro členy. Dokud nějaká zbývá, kopie zůstane jen pro členy a skupina s pozastaveným náborem začíná na „Veřejná“, aby se akce zdarma nevyčerpala bez ptaní.
- **Přehled organizátorovi 48 h předem** (#405): s `PREMIUM_ENABLED` odkaz „Topovat akci“ na `/akce/:id?topovat=1`, kde se dialog otevře sám. Jen když by akci šlo topovat (`toppingRefusal`): ne u akce jen pro členy nebo přes odkaz a ne u právě topované.
