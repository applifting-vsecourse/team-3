# Tarify, simulovaná platba a topování (#354, #69)

Monetizace podle rozhodnutí PO z 29. 11. (komentáře k #354 a #69): tarif Plus obsahuje 3 topování měsíčně, další jde dokoupit jednotlivě i bez Plus, obojí stejnou simulovanou platbou. Skutečná platební brána není a nic se neplatí.

Celé je to za přepínačem `PREMIUM_ENABLED` (frontend `VITE_PREMIUM_ENABLED`, oba stejně). Vypnuté: API modulu je `404` (`PremiumEnabledGuard`), každý má `free`, akce nejde topovat a přehled organizátorovi (#405) nemá „Topovat akci“. Už topované akce se neuplatní: `isPromoted` je `false` a nic se nepředřazuje (jediné místo je `toPublicEvent` v `EventRepository`); data (`promotedUntil`, `Topping`) zůstanou a po zapnutí znovu platí. Lokálně je zapnuté v `.env.example`, staging viz [`docs/tarify-a-topovani.md`](../../../../../docs/tarify-a-topovani.md).

## Model

- `Subscription` (`subscription`): do kdy je Plus zaplacené (`validUntil`). Potvrzená platba `subscription` ho prodlouží o kalendářní měsíc, od teď, nebo od konce běžícího měsíce (zaplatit dřív o nic nepřijde).
- `Payment` (`payment`): `subscription` = měsíc Plus, `promotion` = jedno dokoupené topování. Jen částka (Kč), typ, stav (`pending` → `confirmed`) a případně `eventId`, akce, ze které platba vyšla. **Údaje z karty se nikdy neukládají ani nelogují**: DTO je ověří, doména je zkontroluje a zahodí.
- `Topping` (`topping`): jedno použité topování akce. `source` je `plan` (z měsíčních 3, `period` = pražský měsíc „2026-11“) nebo `purchased`. `startsAt`/`endsAt` je doba topování, `refundedAt` vrácení při zrušení akce.
- `Event.promotedUntil`: do kdy je akce nahoře. Akce je topovaná (`isPromoted`), když je zveřejněná, ještě nezačala a `promotedUntil` je v budoucnu ([`event/domain/promoted.ts`](../event/domain/promoted.ts)).

Zůstatek se nepočítá do sloupce, ale z řádků: z tarifu `3 − použitá topování tohoto měsíce` (jen s platným Plus), dokoupená `potvrzené platby promotion − použitá dokoupená`. Vrácené (`refundedAt`) se nepočítají. Nevyužitá z tarifu se do dalšího měsíce nepřevádějí, dokoupená nepropadají.

Topování z tarifu vrácené až v dalším měsíci (topováno 30. 11., akce zrušená 1. 12.) se připíše k měsíci, kdy se vrátilo: listopad už skončil, takže v prosinci je k dispozici o jedno víc (4). Počítá se to z řádků: topování z tarifu s jiným `period`, než je tento měsíc, a s `refundedAt` v tomto měsíci (`creditedFromPlanThisMonth`).

## Pravidla (čisté funkce, každá s testem)

- [`domain/plan.ts`](domain/plan.ts): ceny (`PRICES`: Plus 99 Kč/měsíc, topování 49 Kč — návrh pro PO), `planOf`, pražský měsíc (`pragueMonthOf`, `startOfNextPragueMonth`), prodloužení Plus (`plusValidUntilAfterPayment`, 31. 1. + měsíc = konec února), kdy se topování doplní (`nextRefillAt`: 1. den dalšího pražského měsíce, jen když Plus tehdy ještě platí).
- [`domain/topping.ts`](domain/topping.ts): topování trvá 3 dny a nejdéle do začátku akce (`toppingEndsAt`), zůstatek (`toppingBalance`), nejdřív se bere z tarifu, protože propadá (`pickToppingSource`), a kdo smí topovat (`toppingRefusal`): jen organizátor (ne ostatní správci skupiny, topování platí jeden člověk ze svého tarifu), zveřejněná veřejná akce, která ještě nezačala a topovaná už není (`NOT_ORGANIZER`, `EVENT_NOT_PUBLISHED`, `EVENT_STARTED`, `EVENT_NOT_PUBLIC`, `ALREADY_PROMOTED`). Akce jen pro členy nebo neveřejná se v seznamech neukazuje, topování by jí nic nepřineslo. Po skončení topování jde akci topovat znovu.
- [`domain/card.ts`](domain/card.ts): simulovaná karta. Projde jen testovací karta Stripe `4242 4242 4242 4242`, `4000 0000 0000 0002` banka zamítne (`CARD_DECLINED`, 402), jakékoli jiné platné číslo je `TEST_CARD_ONLY` (400), aby nikdo do dema nezadával svou kartu. Dál Luhn, platnost `MM/RR` do konce měsíce, CVC 3–4 číslice.

## Souběh

Každá změna zůstatku běží v jedné transakci pod `pg_advisory_xact_lock(hashtext('premium:' + userId))` ([`repositories/premium.repository.ts`](repositories/premium.repository.ts)):

- **Topování** zamkne uživatele, pak řádek akce (`SELECT … FOR UPDATE`), znovu ověří pravidla, spočítá zůstatek, zapíše `Topping` a `promotedUntil`. Dvě záložky tak jedno topování neutratí dvakrát a akci netopnou dvakrát.
- **Potvrzení platby** je idempotentní: stav se mění jen z `pending` (`updateMany` s podmínkou), takže opakovaný požadavek (dvojklik, druhá záložka, ztracená odpověď) najde platbu potvrzenou, odpoví stejně a nic dalšího nedá. Plus se prodlouží ve stejné transakci.
- **Zrušení akce** (`EventRepository.cancelEvent`) v jedné transakci zruší akci, smaže `promotedUntil` a vrátí běžící topování (`refundEventToppings`). Topování, které už doběhlo, se nevrací. Stejně je vrátí deaktivace skupiny, která ruší všechny své nadcházející akce (`GroupRepository.deactivateGroup`, `refundGroupEventToppings`). Deaktivace akce superadminem topování nevrací ani nezastaví: po obnovení akce doběhne.

## API

Všechno za `PREMIUM_ENABLED`; uživatel je vždy ze session, cenu určuje server.

- `GET /api/plans` (veřejné): ceny, 3 topování měsíčně, 3 dny, denní limit žádostí o přátelství (free 20, plus 50).
- `GET /api/premium/me`: tarif, `plusValidUntil`, `toppings: { fromPlan, purchased, total, refillsAt }` (Můj profil).
- `POST /api/payments` `{ product: "plus" | "topping", eventId? }`: čekající platba. `eventId` musí být akce přihlášeného organizátora (jinak `404 EVENT_NOT_FOUND`); aplikace se po zaplacení vrátí na její detail.
- `GET /api/payments/:id`: vlastní platba (cizí je `404 PAYMENT_NOT_FOUND`).
- `POST /api/payments/:id/confirm` `{ cardNumber, expiry, cvc }`: zaplatit. `200` s platbou a novým stavem tarifu; `400` u chybné karty a `TEST_CARD_ONLY`, `402 CARD_DECLINED`. Zamítnutá platba zůstane `pending`, jde zkusit jinou kartou.
- `GET /api/events/:eventId/topping`: pro dialog: `refusal`, `promotedUntil`, `endsAtIfToppedNow`, zůstatek a tarif. Jen organizátor (`403 NOT_ORGANIZER`).
- `POST /api/events/:eventId/topping`: použije jedno topování. `402 NO_TOPPINGS` (dokoupit), `403`, `404`, `409` podle `toppingRefusal`.

Zápisy mají `VerifiedUserGuard` a `WriteThrottlerGuard`, čtení `AuthenticatedUserGuard`, `GET /api/plans` `PublicReadThrottlerGuard`.

## Kde se tarif projeví jinde

- **Seznamy**: topované akce jsou první v `/api/events` (i ty, které by limit seznamu odřízl, `withPromoted`) a v sekcích úvodní stránky (`buildHomeEventSections`, `isPromoting`), v každém řazení, ale jen v seznamu s místem: s lokalitou, okolím nebo výřezem mapy (`isPromotingList`), a na úvodní stránce s lokalitou. Celé Česko bez místa (v seznamu i na úvodní stránce), „Nejbližší akce“ prázdné lokality (#299) a náhradní sekce úvodní stránky (`isWidened`) zůstávají v pořadí podle data nebo vzdálenosti, jinak by topovaná akce 200 km daleko vytlačila akce za rohem (review #567). Proběhlé se netopují. Karta má štítek „Topováno“, mapa topovaný špendlík.
- **Najdi parťáka** (#473): `PremiumService.planOf` dává `FriendshipService` a `InviteService` skutečný tarif, Plus zvedne denní limit žádostí z 20 na 50.
- **Přehled organizátorovi 48 h předem** (#405): s `PREMIUM_ENABLED` odkaz „Topovat akci“ na `/akce/:id?topovat=1`, kde se dialog otevře sám. Jen když by akci šlo topovat (`toppingRefusal`): ne u akce jen pro členy nebo přes odkaz a ne u právě topované.
