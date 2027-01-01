# Přátelé (B-017, #307)

Uživatel se spojí s lidmi, které zná, a u přítele vidí, kam jde. Schválený koncept a texty jsou v komentáři k #307 (18. 11.), obrazovky ve Figmě v sekci „Přátelé (#307)“ na stránce Účet.

## Model

`Friendship` (`friendship`): jedna žádost na dvojici lidí, bez ohledu na to, kdo žádal. `pairKey` jsou obě ID seřazená a spojená dvojtečkou (`friendshipPairKey`); unikátní index na něm hlídá dvojici v databázi, i když oba požádají ve stejnou chvíli. Stavy `pending` (žádost čeká), `accepted` (přátelé, `acceptedAt`), `rejected` (příjemce tiše odmítl). Účet se v aplikaci maže jen nastavením `deletedAt`, takže záznam zůstane; smazané a zablokované účty se v seznamech nezobrazují, jejich profil vrací 404 a nová žádost na ně `USER_NOT_FOUND`. Kaskáda v databázi (`onDelete: Cascade`) platí jen pro skutečné smazání řádku uživatele.

## Pravidla

Čisté funkce v [`domain/friendship.ts`](domain/friendship.ts), každý stav s testem:

- **Vztah k druhému** (`friendshipState`) z pohledu přihlášeného: `friends`, `outgoing` (moje žádost čeká, i po tichém odmítnutí), `incoming` (jeho žádost čeká na mě), `none`, `self`.
- **Přidat do přátel** (`decideRequest`): nová žádost; když už ten druhý žádá mě, je to přijetí; ten, kdo dřív odmítl, může poslat vlastní žádost (záznam se otočí). Ne sám sobě (`SELF`), ne znovu (`ALREADY_REQUESTED`, i po tichém odmítnutí), ne přátelům (`ALREADY_FRIENDS`). Zablokovaný nebo smazaný účet je `USER_NOT_FOUND`, stejně jako jeho profil.
- **Odmítnout** (`decideReject`): jen žádost, která čeká na mě (`NO_REQUEST`). Tiše, odesílatel dál vidí „Žádost odeslána“.
- **Zrušit žádost / Odebrat z přátel** (`decideRemove`): moje žádost (i odmítnutá) nebo přátelství se smaže a pak jde poslat žádost znovu (rozhodnuto 18. 11., ochranu proti opakovaným žádostem zatím neřešíme). Žádost, která čeká na mě, se odmítá, ne maže (`NO_FRIENDSHIP`).

## API

Jen pro přihlášené, uživatel je vždy ze session, `:userId` je ten druhý. Změny chce `VerifiedUserGuard` (zablokovaný účet nic nemění), čtení stačí přihlášení.

- `GET /api/friends`: přátelé podle jména (české řazení) se zájmy, `incoming` a `outgoing` žádosti od nejnovější (`requestedAt`). Všechno najednou, bez stránkování; profil si vezme první položky a počty. Zablokované a smazané účty v seznamech nejsou.
- `POST /api/friends/:userId`: žádost, nebo přijetí.
- `PATCH /api/friends/:userId` s `{ "status": "rejected" }`: odmítnutí.
- `DELETE /api/friends/:userId`: zrušení žádosti nebo odebrání přítele.

Každá změna odpoví `{ state }`, vztahem k druhému po akci, pro tlačítko na jeho profilu. Zápisy jsou podmíněné stavem, ze kterého pravidla rozhodla (`updateMany` / `deleteMany`): co mezitím vyřídila jiná záložka, se nepřepíše. Když dva požádají současně, druhý zápis narazí na unikátní `pairKey` a service rozhodne znovu, tedy přijme.

Na veřejném profilu (`GET /api/users/:id`, modul `user`) je `friendship` a pro přítele „Kam jde“, viz [`../user/README.md`](../user/README.md).

## Společní přátelé (#473)

`FriendshipService.mutualFriendsCounts` řekne pro každého z daných lidí, kolik mých přátel je i jeho přítel. Počítá jen přátelství `accepted` na obou stranách a jen moje aktivní přátele (ověřený e-mail, ne zablokovaný ani smazaný, jako `GET /api/friends`). Pod 2 vrací `null` (`MUTUAL_FRIENDS_SHOWN_FROM` v [`domain/mutual-friends.ts`](domain/mutual-friends.ts)), protože počet 1 by prozradil konkrétní přátelství. Jména nikdy neopouštějí repozitář, ten vrací jen id.

## Denní limit (#84)

Nových žádostí je nejvýš 20 za pražský den. Číslo dává jedna čistá funkce `dailyRequestLimit(plan)` v [`domain/request-limit.ts`](domain/request-limit.ts) (#473): `free` 20, `plus` 50. Placený tarif limit jen zvýší, nikdy ho nezruší. Tarif bere `FriendshipService` i `InviteService` z modulu `premium` (`PremiumService.planOf`, #354): `plus` s placeným měsícem Plus, jinak `free`; s `PREMIUM_ENABLED=false` má každý `free`. API vrací stav jako `limit: { left, perDay, resetsAt, plan }`, kde `resetsAt` je příští pražská půlnoc (ISO). Platí to pro novou žádost i pro znovu poslanou, přijetí cizí žádosti limit nemá. Hlídá to jedno místo, `FriendRequestLimitRepository.limited`, přes které jde `FriendshipService.request` i „Poslat žádost“ z pozvánky (#406, #554, `InviteService.accept`). `POST /api/friends/:userId`, „Přidat“ v Najdi parťáka i pozvánka tak odpoví stejně: `429 FRIEND_REQUEST_DAILY_LIMIT`. Počítá se vlastní záznam odeslaných žádostí `FriendRequestLog` (jen kdo a kdy). Zrušená žádost smaže řádek `Friendship` i své upozornění (#430), záznam zůstane, takže zrušit a poslat znovu limit neobnoví. Počet a zápis běží v jedné transakci pod `pg_advisory_xact_lock(hashtext(žadatel))` (`FriendRequestLimitRepository`), takže dvě souběžné žádosti limit nepřekročí.

Z Najdi parťáka má Free se zapnutými tarify (`PREMIUM_ENABLED`) navíc kvótu 3 přidání za pražský den (`deckRequestQuota`, #354); další jsou za Plus. Do kvóty se počítají jen žádosti z balíčku (`FriendRequestLog.fromDeck`), žádost z profilu nebo z pozvánky a přijetí žádosti nikdy, ty hlídá jen limit výše. Plus kvótu nemá, jen svých 50. Kvóta je hranice tlačítka „Přidat“ v balíčku, ne ochrana proti spamu: `POST /api/friends/:userId` ji nemá (žádost z profilu je zdarma). Jméno na kartě v balíčku vede na profil, takže po vyčerpání kvóty jde člověka z balíčku přidat i odtud přes „Přidat do přátel“ (nebo přímo přes API) a hlídá to jen limit 20 výše. Hláška po vyčerpání kvóty proto slibuje jen „Tady můžeš zase přidávat zítra od 0:00.“ (`freeLimitReached`). Je to vědomé (review #658): zabránit by šlo jen tím, že by se kvóta počítala i u žádostí z profilu, a ty mají zůstat zdarma.

## Upozornění

Nová žádost (i odeslaná znovu) přijde tomu, koho žádám, přijetí tomu, kdo žádal: do centra upozornění i e-mailem (#86, `FriendshipService.request` → `NotificationService.notify`, až po zápisu, který se opravdu stal). Odmítnutí a odebrání zůstávají tichá.

## Pozvánka od kamaráda (#406, #554)

Každý má osobní odkaz `/pozvanka/{kód}`. Kód je 16 náhodných bajtů z CSPRNG (128 bitů podle OWASP Session Management Cheat Sheet) jako base64url, 22 znaků, bez jména, e-mailu i id (`user.inviteCode`). Vzniká při prvním `GET /api/invites/me`, nevyprší a jde vyměnit („Vytvořit nový odkaz“, starý hned přestane platit). Kdo se přes odkaz zaregistroval, je v `user.invitedById` (`invitedAt`): zvoucí z toho vidí jen počet, ne jména. Odměny nejsou.

Od #554 (PO 29. 11.) odkaz otevře veřejný profil zvoucího. Nepřihlášený tam vidí jméno, iniciály a zájmy a rozmazané „Kam jde“ s výzvou k registraci (frontend, `apps/frontend/src/features/invites`). Posledním krokem onboardingu je **žádost o přátelství, kterou zvoucí přijme nebo odmítne** jako každou jinou. Přátelství rovnou z pozvánky už nevzniká (Discord: přítel se ukáže, až žádost přijme; rešerše v #554).

Pravidla jsou čisté funkce v [`domain/invite.ts`](domain/invite.ts), každý případ s testem:

- **Kdo je pozvaný** (`inviteClaim`): nový účet (do 14 dnů od registrace), který ještě nikdo nepozval, a zvoucí nemá za posledních 24 hodin 20 registrací přes svůj odkaz (20 na zvoucího za den). Pozvaný je jen jednou, rozhoduje o tom jen to, co zvoucímu přijde. Jinak se kód tiše ignoruje: starší účet, pozvaný už dřív (i tímhle zvoucím), nebo nad limitem.
- **„Poslat žádost“ z pozvánky** (`decideInviteAccept`): vždy obyčejné „Přidat do přátel“ (`decideRequest`). Žádost čeká na zvoucího a jde přes denní limit žádostí (#84). Když zvoucí žádal první, je to přijetí jeho žádosti (oba řekli ano). Žádost pozvaného, kterou zvoucí tiše odmítl, zůstane, jak je: odkaz jeho „ne“ nepřebije. Sám sebe nepozveš (`SELF`), přátelům se nic nemění, opakované odeslání (dvojklik, druhá záložka) nic nezapíše ani neoznámí.

API:

- `GET /api/invites/me` (`VerifiedUserGuard`): `{ code, url, joinedCount }`. Odkaz se skládá z `FRONTEND_URL`, nikdy z hlavičky `Host`.
- `POST /api/invites/me/regenerate` (`VerifiedUserGuard`): nový kód.
- `GET /api/invites/:code` (veřejné): `{ id, nickname, interests, upcomingEventsCount }` zvoucího, tedy jen to, co ukazuje i veřejný profil nepřihlášenému: přezdívku, nikdy celé jméno (#346) (nejvýš 3 zájmy pro banner na registraci), a **jen počet** nadcházejících akcí pro rozmazané „Kam jde“: veřejné, publikované, neskončené, kam má zvoucí schválené místo nebo je pořádá, nejvýš 3 jako u přítele (`publicUpcomingEventsWhere` v modulu `user`, `count` s `take`). Samotné akce (název, místo, čas) nepřihlášený nikdy nedostane, ani z databáze se nenačtou. Neplatný, vyměněný kód i zablokovaný, smazaný nebo neověřený zvoucí jsou stejná 404 `INVITE_NOT_FOUND`, takže odpověď nic dalšího o účtech neprozradí. Navíc nejvýš 60 dotazů z jedné IP za 10 minut, pak 429 (`InviteLookupThrottlerGuard`).
- `GET /api/invites/:code/preview` (veřejné, #475): malé HTML s Open Graph a Twitter tagy pro náhled odkazu ve WhatsAppu, Messengeru, iMessage a dalších. Crawlery JavaScript nespouští, proto je na ně z `/pozvanka/{kód}` přesměruje nginx frontendu podle User-Agentu (`apps/frontend/nginx.conf`), lidé dostanou SPA jako dřív. Titulek „{přezdívka} tě zve na HobbyHub“: jen první slovo přezdívky (#346), nejvýš 30 znaků, escapované (minimalizace dat, náhled zůstává v cache Meta a Apple i po změně jména nebo smazání účtu). Neplatný, vyměněný kód i zablokovaný, smazaný nebo neověřený zvoucí dostanou stejnou stránku s obecným titulkem „Pozvánka na HobbyHub“ a status 200. Obrázek je statický `og-hobbyhub.png` z `FRONTEND_URL`, `og:url` je samotný odkaz `/pozvanka/{kód}` z `FRONTEND_URL` (crawler, který ho otevře, dostane od nginx zase tenhle náhled se stejným `og:url`, takže řetěz končí). Člověka, který se sem dostane, pošle `<meta http-equiv="refresh">` nebo odkaz „Pokračovat na HobbyHub“ na `/pozvanka/{kód}?z=nahled`; s `z` ho nginx zpátky na náhled nepošle, takže mezi odkazem a náhledem nevznikne smyčka ani u vestavěného prohlížeče Viberu, který má v User-Agentu „Viber“ jako jeho crawler (zkažený kód na úvodní stránku a do stránky se nevrací). Bez skriptu. `Cache-Control: public, max-age=3600`, limit veřejného čtení 600 za minutu z IP (`PublicReadThrottlerGuard`), protože crawlery Meta chodí z mnoha adres a ptají se při každém sdílení. Čisté skládání stránky je v [`domain/invite-preview.ts`](domain/invite-preview.ts) s testy.
- `POST /api/invites/:code/accept` s `{ "befriend": true | false }` (`VerifiedUserGuard`): odpověď na poslední krok onboardingu, `true` = „Poslat žádost“, `false` = „Teď ne“. `{ state }` je vztah ke zvoucímu po akci, po žádosti `outgoing`.

Zvoucí se o novém pozvaném dozví jednou a jedním upozorněním (`friend-invite-joined`, do centra i e-mailem, #86): „{jméno} je nově na HobbyHubu díky tvé pozvánce a posílá ti žádost o přátelství.“ (místo samostatného `friend-request`), „… Jste přátelé.“, když pozvaný přijal žádost zvoucího, nebo jen první věta po „Teď ne“. Vede na profil pozvaného, kde je karta žádosti s „Přijmout“ a „Odmítnout“, takže zvoucí nejdřív vidí, kdo to je. Upozornění se žádostí má vlastní druh `friend_invite_joined_request`, ostatní dvě `friend_invite_joined`. Po vyřízení nebo zrušení žádosti zmizí `friend_invite_joined_request` stejně jako `friend_request` (#430, `requestNoticeWhere` podle druhu, ne podle textu); „… je nově díky tvé pozvánce.“ po „Teď ne“ a „… Jste přátelé.“ zůstanou, i když později přijde a vyřídí se obyčejná žádost (review #564). Starší upozornění se žádostí převedla na nový druh jednou migrace `20261130080100_invite_joined_request_rows` podle uloženého textu. E-mail radí, co s odkazem, který se dostal k cizímu (žádost nepřijímat, vytvořit nový odkaz). Další odpověď téhož pozvaného je obyčejná žádost a přijde jako žádost, nebo jako přijetí, když zvoucí žádal první.

Frontend drží kód z odkazu v `localStorage` (30 dní, uloží ho jen nepřihlášený) a v `from` přes registraci, ověření e-mailu i Google, viz `apps/frontend/src/features/invites`. Po odpovědi v onboardingu se kód z prohlížeče smaže.

Známé omezení: když se v onboardingu nepodaří načíst zvoucího (výpadek sítě), krok se přeskočí, aby onboarding neblokoval. Kód zůstane v prohlížeči, ale znovu se nabízí jen v onboardingu, takže pozvánka propadne. Přes odkaz pak jde poslat obyčejná žádost na profilu zvoucího.
