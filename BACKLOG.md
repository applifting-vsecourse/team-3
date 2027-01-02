# HobbyHub – Backlog pro agenta (MVP)

Zdroj: `HobbyHub_User_Stories_MVP.md` (US-01 až US-19 odvozené z Feature breakdownu v3.4 po FB1 s PO, US-20 až US-22 z planningu sprintu 4, US-23 až US-28 z planningu sprintu 5) a technické features z epicu _Technický základ_ (F-59 až F-67). Backlog rozkládá user stories na úkoly velikosti jednoho pull requestu, seřazené tak, aby agent mohl brát jeden po druhém shora.

---

## Jak s backlogem pracuje agent

1. **Ber úkoly v pořadí.** Úkol začni, jen když jsou hotové všechny úkoly v řádku _Závisí na_.
2. **Jeden úkol = jeden PR.** Název PR: `B-0XX: <název úkolu>`. Do popisu dej odkaz na US.
3. **Před prací přečti** `AGENTS.md` a `DESIGN.md`. DESIGN.md je závazný (tokeny, žádné vnořené karty, tři stavy seznamu).
4. **Kopíruj vzor feature akcí (`event`, #38):** Prisma model → seed → repository → service → controller s DTO → zod schéma na FE → TanStack Query → stránka. Backend v `apps/backend/src/modules/<feature>/`, frontend v `apps/frontend/src/features/<feature>/`.
5. **UI ovládací prvky jen z kitu** (`pnpm dlx shadcn@latest add <name>`), bez stínů na kartách a inputech.
6. **Validace vždy na FE i BE.** Oprávnění kontroluj na backendu (organizátor smí jen svou akci, správce jen svou skupinu, admin jen role `admin`).
7. **Testy jsou součást úkolu.** Každý BE úkol má unit testy service vrstvy (vzor `events.service.spec.ts`), pravidla kapacity, stavů a oprávnění pokrytá testem. Před PR projdi `pnpm check-all`.
8. **Po změně schématu** vytvoř migraci `pnpm backend prisma:migrations:run` a rozšiř seed.
9. **Narazíš na otevřenou otázku** (sekce na konci)? Nevymýšlej řešení, použij výchozí volbu z tabulky a zapiš to do PR.
10. **Mimo rozsah znamená mimo rozsah.** Co v úkolu není, nedělej (chat, QR docházka, GPS, reklamy…).

**Velikost:** S = do půl dne, M = cca den, L = víc dní (zvaž rozdělení).
**Vrstva:** BE = backend, FE = frontend, FS = obojí.

---

## Přehled a pořadí

| ID                             | Úkol                                                          | US / F              | Vrstva | Vel. | Závisí na           |
| ------------------------------ | ------------------------------------------------------------- | ------------------- | ------ | ---- | ------------------- |
| **Fáze 0 – Základ**            |                                                               |                     |        |      |                     |
| B-001                          | Přejmenování na HobbyHub a navigace                           | F-67                | FE     | S    | –                   |
| B-002                          | Číselník aktivit a lokalit                                    | US-02, US-05        | BE     | S    | –                   |
| B-003                          | Rozšíření modelu uživatele                                    | US-04, US-05        | BE     | S    | –                   |
| B-004                          | Mapová komponenta                                             | US-02, US-11        | FE     | M    | –                   |
| **Fáze 1 – Účet**              |                                                               |                     |        |      |                     |
| B-010                          | Registrace e-mailem a heslem                                  | US-04               | FS     | S    | B-003               |
| B-011                          | Ověření e-mailu a guard ověřeného uživatele                   | US-04               | FS     | M    | B-010               |
| B-012                          | Přihlášení, zapomenuté heslo, návrat na akci                  | US-04               | FE     | S    | B-010               |
| B-013                          | Profil uživatele (data + stránka)                             | US-05               | FS     | M    | B-002, B-003        |
| B-014                          | Viditelnost údajů v profilu                                   | US-05               | FS     | S    | B-013               |
| B-015                          | Změna hesla a e-mailu                                         | US-05               | FE     | S    | B-012               |
| B-016                          | Potvrzení věku 18+ a souhlasy při registraci                  | US-04, F-65         | FS     | S    | B-010, B-081        |
| B-017                          | Přátelé                                                       | US-22               | FS     | M    | B-013, B-044        |
| **Fáze 2 – Akce a objevování** |                                                               |                     |        |      |                     |
| B-020                          | Model akce                                                    | US-11               | BE     | M    | B-002, B-003        |
| B-021                          | Založení akce – API                                           | US-11               | BE     | M    | B-020, B-011        |
| B-022                          | Založení akce – formulář                                      | US-11               | FE     | M    | B-021, B-004        |
| B-023                          | Veřejný výpis akcí – API s filtry                             | US-02               | BE     | M    | B-020               |
| B-024                          | Seznam akcí s filtry                                          | US-02               | FE     | M    | B-023               |
| B-025                          | Mapový pohled akcí                                            | US-02               | FE     | M    | B-024, B-004        |
| B-026                          | Detail akce a sdílený odkaz                                   | US-03               | FS     | M    | B-023               |
| B-027                          | Úvodní stránka s lokalitou podle IP                           | US-01               | FS     | M    | B-023, B-026        |
| B-028                          | Úprava a zrušení akce                                         | US-13               | FS     | M    | B-022, B-026        |
| B-029                          | Interaktivní mapa a hledání podle názvu                       | US-02               | FE     | M    | B-025               |
| **Fáze 3 – Účast**             |                                                               |                     |        |      |                     |
| B-030                          | Model účasti                                                  | US-06               | BE     | S    | B-020               |
| B-031                          | Přihlášení, žádost a odhlášení – API                          | US-06               | BE     | M    | B-030, B-011        |
| B-032                          | Přihlášení na akci – UI v detailu                             | US-06, US-04        | FE     | M    | B-031, B-026, B-012 |
| B-033                          | Správa účastníků – API                                        | US-12               | BE     | M    | B-031               |
| B-034                          | Stránka správy akce                                           | US-12, US-13        | FE     | M    | B-033, B-028        |
| B-035                          | Moje akce                                                     | US-07               | FS     | M    | B-031               |
| **Fáze 4 – E-maily**           |                                                               |                     |        |      |                     |
| B-040                          | Jednotná e-mailová šablona a notifikační služba               | US-08               | BE     | M    | –                   |
| B-041                          | E-maily při změnách účasti a akce                             | US-08, US-12, US-13 | BE     | M    | B-040, B-033, B-028 |
| B-042                          | Zpráva všem schváleným účastníkům                             | US-12               | FS     | S    | B-040, B-034        |
| B-043                          | Plánované e-maily (připomínka, chybí lidé, výzva k hodnocení) | US-08, US-09        | BE     | M    | B-041               |
| B-044                          | Centrum upozornění v aplikaci                                 | US-21               | FS     | M    | B-041               |
| **Fáze 5 – Skupiny**           |                                                               |                     |        |      |                     |
| B-050                          | Model skupiny a členství                                      | US-16, US-17        | BE     | S    | B-002, B-003        |
| B-051                          | Založení, úprava a deaktivace skupiny                         | US-16               | FS     | M    | B-050, B-011        |
| B-052                          | Stránka skupiny a hledání skupin                              | US-16               | FS     | M    | B-051               |
| B-053                          | Členství ve veřejné a neveřejné skupině                       | US-17               | FS     | M    | B-052               |
| B-054                          | Jmenování správců                                             | US-16               | FS     | S    | B-053               |
| B-055                          | Akce skupiny                                                  | US-18               | FS     | M    | B-053, B-022, B-034 |
| B-056                          | Moje skupiny                                                  | US-17               | FS     | S    | B-053               |
| **Fáze 6 – Důvěra**            |                                                               |                     |        |      |                     |
| B-060                          | Hodnocení akce, organizátora a účastníka                      | US-09               | FS     | M    | B-031, B-043        |
| B-061                          | Nahlášení uživatele, akce, skupiny, hodnocení                 | US-10               | FS     | S    | B-060, B-052        |
| B-062                          | Administrace – přístup a fronta nahlášení                     | US-19               | FS     | M    | B-061               |
| B-063                          | Zásahy superadmina a jejich historie                          | US-19               | FS     | M    | B-062               |
| **Fáze 7 – Monetizace**        |                                                               |                     |        |      |                     |
| B-070                          | Tarify a simulovaná platba kartou                             | US-14               | FS     | –    | –                   |
| B-071                          | Paywall placených funkcí                                      | US-14               | FS     | –    | B-070               |
| B-072                          | Evidence docházky (odloženo)                                  | –                   | FS     | M    | B-071, B-034        |
| B-073                          | Topování akce                                                 | US-15               | FS     | M    | B-071, B-025        |
| B-074                          | Propagace akce                                                | US-15               | FS     | –    | B-071               |
| **Fáze 8 – Dokončení**         |                                                               |                     |        |      |                     |
| B-080                          | Export dat a smazání účtu                                     | US-05               | FS     | M    | B-060, B-055        |
| B-081                          | Právní stránky a souhlasy                                     | F-65                | FE     | S    | B-010               |
| B-082                          | Ukázková data pro demo                                        | F-64                | BE     | M    | B-073, B-063        |
| B-083                          | Smoke test klíčových scénářů                                  | F-61                | FS     | M    | B-073               |
| B-084                          | Monitoring, logy a zálohy                                     | F-62, F-63          | BE     | S    | –                   |
| B-085                          | Odstranění vzorové quack feature                              | –                   | FS     | S    | B-024               |
| **Fáze 9 – Objevování a lidé** |                                                               |                     |        |      |                     |
| B-090                          | Oblíbené akce                                                 | US-23               | FS     | –    | –                   |
| B-091                          | Podobné akce na detailu akce                                  | US-24               | FS     | –    | –                   |
| B-092                          | Najdi parťáka (swipe)                                         | US-25               | FS     | –    | –                   |
| B-093                          | Přezdívka a celé jméno                                        | US-26               | FS     | –    | –                   |
| B-094                          | Pozvánka do aplikace od kamaráda                              | US-27               | FS     | –    | –                   |
| B-095                          | Pozvánka do skupiny odkazem                                   | US-28               | FS     | –    | –                   |
| B-096                          | Skupiny podle místa                                           | US-16               | FS     | –    | –                   |

Staging a CI/CD (F-59, F-60) už v repu jsou (`.github/workflows/ci.yml`, `deploy.yml`). Pokud agent změní build, nesmí je rozbít.

---

# Fáze 0 – Základ

### B-001 Přejmenování na HobbyHub a navigace

`F-67` · FE · S · závisí na: –

**Cíl:** Aplikace se jmenuje HobbyHub a hlavička vede na hlavní části.

- V hlavičce, `<title>`, `Seo` a logu nahraď „Quacker“ za „HobbyHub“.
- Navigace v hlavičce: **Akce**, **Skupiny**, **Moje** (jen přihlášený; do #304 „Moje akce“), **Administrace** (jen role `admin`). Zatím neexistující cesty vrací stránku „Připravujeme“, ne 404.
- Na mobilu spodní navigace podle designu: návštěvník **Akce**, **Skupiny**, **Přihlásit**; přihlášený **Akce**, **Skupiny**, **Moje** (ikona záložky, #304), **Profil**. Mapa není samostatná položka, je součástí `/akce` (B-025).

**Hotovo, když:**

- [ ] Slovo „Quacker“ se v UI nikde nezobrazuje.
- [ ] Odkazy v hlavičce odpovídají roli přihlášeného.

---

### B-002 Číselník aktivit a lokalit

`US-02, US-05, US-11, US-16` · BE · S · závisí na: –

**Cíl:** Aktivity a lokality jsou jednotné pro akce, skupiny, profil i filtry.

- Aktivity mají **dvě úrovně: kategorie › aktivita** (víc úrovní ne, na mobilu se špatně prochází). Prisma model `ActivityCategory` (`id`, `slug`, `name`, `icon`, `sortOrder`) a `Activity` (`id`, `slug`, `name`, `categoryId`, `sortOrder`, `keywords` – pole synonym pro hledání). Akce, skupina i zájem v profilu se vždy váže na aktivitu, ne na kategorii.
- Jen aktivity, kde se skládá parta (HobbyHub není katalog koncertů, trhů ani kulturních akcí). Kategorie jsou vyvážené (8 kategorií po 5–6 aktivitách), aby se daly projít na mobilu. Seznam navrhl tým 20. 10., s PO ho konzultujeme na standupu 23. 10. Seed:
  - **Týmové sporty:** fotbal a malá kopaná, florbal, volejbal, basketbal, nohejbal, ultimate frisbee
  - **Raketové sporty:** tenis, badminton, squash, stolní tenis, padel
  - **Pohyb a tanec:** běh, jóga, workout, tanec, plavání, bruslení (in-line i led)
  - **Outdoor:** turistika, cyklistika, lezení a bouldering, vodáctví, zimní sporty, geocaching
  - **Hry:** deskové hry, karetní hry, šachy, RPG (D&D apod.), videohry a LAN, únikové hry
  - **Kvízy a jazyky:** pub kvíz, jazykový tandem, čtenářský klub, debatní klub, coding a hackathony
  - **Tvoření a hudba:** jam session, sborový zpěv, kreslení a malování, fotografie, rukodělná dílna, improvizace a divadlo
  - **Komunita:** úklid přírody, komunitní zahrada, pomoc v útulku, společné vaření, sousedská pomoc
- Poslední aktivita v každé kategorii je **„Jiné“** (např. „Jiný týmový sport“), aby organizátor akci zařadil i tehdy, když svou aktivitu v seznamu nenajde. Filtr podle kategorie takové akce najde.
- `keywords` obsahují synonyma a hovorové názvy („pinčes“, „fotbálek“, „D&D“, „boulder“). Seed je plní už teď, hledání v aktivitách i akcích je využije ve sprintu 3 (#57).
- Ikona kategorie odpovídá variantě komponenty `Activity tile` ve Figmě (karta akce ukazuje ikonu kategorie).
- Prisma model `Locality` (`id`, `name`, `parent` – město / městská část, `lat`, `lng`) a seed: Praha + městské části Praha 1–22, Brno, Ostrava, Plzeň, Olomouc, Pardubice, Hradec Králové, Liberec, České Budějovice, Ústí n. L.
- `GET /api/activities` (strom kategorie › aktivity) a `GET /api/localities?query=` (našeptávač) – veřejné.

**Hotovo, když:**

- [ ] Endpointy vrací seedovaná data bez přihlášení.
- [ ] `GET /api/activities` vrací kategorie seřazené podle `sortOrder` a v každé její aktivity.
- [ ] `GET /api/localities?query=pra` vrátí Prahu a její části.

**Mimo rozsah:** Google Places našeptávač (viz otevřené otázky).

---

### B-003 Rozšíření modelu uživatele

`US-04, US-05, US-19` · BE · S · závisí na: –

**Cíl:** Model `User` unese profil, souhlasy a blokaci.

- Přidej pole: `bio`, `homeLocalityId`, `ageConfirmedAt`, `termsAcceptedAt`, `blockedAt`, `blockedReason`, `deletedAt`; vazba M:N `interests` na `Activity`.
- Role: existující enum `UserRole.admin` = **superadmin**. Nový enum nevytvářej.
- Seed: jeden uživatel s rolí `admin` (e-mail a heslo zapiš do tabulky seedovaných uživatelů v README).

**Hotovo, když:**

- [ ] Migrace proběhne nad stávajícími daty bez chyby.
- [ ] Seed vytvoří admina a stávající demo uživatele.

---

### B-004 Mapová komponenta

`US-02, US-03, US-11` · FE · M · závisí na: –

**Cíl:** Jedna znovupoužitelná mapa pro výpis, detail a výběr místa.

- Leaflet + OpenStreetMap dlaždice (výchozí volba, viz otevřené otázky). Komponenta v `src/components/map/`.
- Režimy: **zobrazení špendlíků** (seznam bodů, klik = callback), **jeden bod** (detail), **výběr bodu** (klik do mapy nastaví lat/lng).
- Barvy špendlíků z tokenů (žádný hardcode). Funguje na mobilu (touch, pinch zoom).

**Hotovo, když:**

- [ ] Komponenta má test renderu a její tři režimy jdou použít z jiné stránky.

**Mimo rozsah:** GPS / poloha zařízení (F-08 je Nice to have).

---

# Fáze 1 – Účet

### B-010 Registrace e-mailem a heslem

`US-04` · FS · S · závisí na: B-003

**Cíl:** Registrace odpovídá US-04 v rozsahu sprintu 2.

- Formulář: jméno, e-mail, heslo.
- Silné heslo: min. 10 znaků, písmeno a číslice. Validace v zod schématu na FE **i** na BE (BetterAuth hook / validace před vytvořením účtu).

**Hotovo, když:**

- [ ] Slabé heslo odmítne FE i přímé volání API.

**Mimo rozsah:** potvrzení věku 18+ a souhlasy (B-016, změna 19. 10.), přihlášení přes Google.

---

### B-011 Ověření e-mailu a guard ověřeného uživatele

`US-04` · FS · M · závisí na: B-010

**Cíl:** Do aplikace se přihlásí jen uživatel s ověřeným e-mailem (PO 4. 11.), takže na akce i do skupin se vždy hlásí ověřený uživatel. Řeší S-5 (#236).

- BetterAuth: ověřovací odkaz s platností 24 h (`EMAIL_VERIFICATION_TTL_SECONDS`, šablona `verify-email.tsx` už existuje), `requireEmailVerification: true` – neověřený se nepřihlásí (chyba `EMAIL_NOT_VERIFIED`, žádná session), po registraci se session nezakládá. Po prvním platném ověření odkazem se uživatel rovnou přihlásí (`autoSignInAfterVerification: true`, PO 16. 11., #300). Frontend obnoví session a přes `redirect` (B-012) zachová původní cíl; navazující první přihlášení vede do onboardingu #296. Opětovné otevření už použitého odkazu nevytváří další session; bez session zůstává možnost přihlásit se.
- Kdo je přihlášený, je ověřený: e-mail se ověřuje při registraci a jinak session nevznikne. Při nasazení se smažou session všech uživatelů s `emailVerified = false` (migrace nebo skript v nasazení), takže neověřená session nezůstane ani z doby před změnou.
- FE: po registraci i při pokusu o přihlášení s neověřeným e-mailem obrazovka „Ověř si e-mail“ (Figma B-01a, desktop dialog B-01ad) s „Poslat odkaz znovu“ (s limitem) a „Zpět na přihlášení“. Pruh „Ověř si e-mail“ (`VerifyEmailBanner`) a stavy „neověřený“ na detailu akce a ve formuláři akce se odstraní – přihlášený neověřený uživatel nenastane.
- `VerifiedUserGuard` (vedle `authenticated-user.guard.ts`) zůstává jen jako obrana do hloubky: 403 `EMAIL_NOT_VERIFIED`, když `emailVerified = false`, a dál odmítá zablokovaného uživatele (`blockedAt`). Nové endpointy na něm nestojí – ověření zajišťuje přihlášení. Přihlášení přes Google: e-mail ověřil Google.
- Seed: demo účet Eva (`emailVerified: false`) se nepřihlásí a ukazuje obrazovku B-01a.

**Hotovo, když:**

- [ ] Test guardu: neověřený → 403, zablokovaný → 403, ověřený → projde.
- [ ] Test přihlášení: neověřený e-mailem a heslem se nepřihlásí a nedostane session, ověřený ano; první ověření odkazem vytvoří cookie i session pro ověřený účet.
- [ ] Test registrace: po registraci uživatel není přihlášený a dostane ověřovací e-mail.
- [ ] Test nasazení: po smazání neověřených session nemá žádný uživatel s `emailVerified = false` platnou session.
- [ ] Test FE: po registraci i po odmítnutém přihlášení neověřeného obrazovka „Ověř si e-mail“ s novým odesláním odkazu.

---

### B-012 Přihlášení, zapomenuté heslo, návrat na akci

`US-04` · FE · S · závisí na: B-010

**Cíl:** Uživatel se po přihlášení vrátí tam, odkud přišel.

- Přihlášení e-mailem a heslem; „Zapomenuté heslo“ pošle odkaz (BetterAuth, šablona `reset-password.tsx`) a stránka pro nastavení nového hesla.
- Parametr `redirect` v URL (využij `features/auth/lib/redirect.ts`): po přihlášení i po registraci a ověření se vrátí na původní stránku. Povol jen relativní cesty.

**Hotovo, když:**

- [ ] `/login?redirect=/akce/abc` po přihlášení vede na `/akce/abc`.
- [ ] `redirect=https://evil.com` se ignoruje.

---

### B-013 Profil uživatele

`US-05` · FS · M · závisí na: B-002, B-003

**Cíl:** Uživatel vyplní profil, domovská lokalita je výchozí ve filtrech.

- `GET/PATCH /api/me/profile`: jméno, fotka (URL, viz otevřené otázky), bio (max 500 znaků), zájmy (aktivity), domovská lokalita.
- `GET /api/users/:id` – veřejný profil (PO 4. 11., mění 28. 10.): jméno, zájmy a hodnocení (B-060, vždy s počtem): jak ho hodnotili organizátoři jako účastníka (průměr a hodnocení s komentáři), průměr jako organizátor a průměrné hodnocení akcí, které pořádá. Když pořádal veřejné akce, i historie proběhlých s počtem lidí a průměrem hodnocení akce (Figma B-07). Jen veřejné akce, ne jen pro členy ani soukromé; akce skupin se osobě nepočítají. E-mail, akce, kterých se účastnil, ani skupiny nevrací, ty vidí jen uživatel sám (#179). Víc údajů až s přátelstvím (B-014).
- FE: stránka `/profil` (úprava a přehled mých akcí, skupin a hodnocení, #178) a `/uzivatele/:id` (zobrazení, #179). Onboarding `/vitej` (PO 10. 11., sprint 4, US-20): krokový průvodce při prvním přihlášení – po registraci e-mailem až po ověření e-mailu a přihlášení (B-011, do té doby session nevzniká), přes Google hned; Figma B-08 / B-08d – domovská lokalita (předvyplněná odhadem), zájmy výběrem jako filtr A-02a, případně další údaje. „Uložit a ukázat akce“ vede na /akce s „Podle tvých zájmů“, „Teď ne“ průvodce přeskočí a znovu se nenabízí; údaje jdou změnit v `/profil`.
- Sprint 3 (#178): jméno, domovská lokalita a zájmy; fotka a bio zůstávají v #64.

**Hotovo, když:**

- [ ] Uložená domovská lokalita se předvyplní ve filtru výpisu akcí (až bude B-024).
- [ ] Testy validace (délka bia, neexistující aktivita).

---

### B-014 Viditelnost údajů v profilu

`US-05` · FS · S · závisí na: B-013

**Cíl:** Uživatel rozhoduje, kdo vidí fotku, bio a navštívené akce.

> Odloženo (PO 28. 10.): nastavení viditelnosti přijde až s přátelstvím. Do té doby veřejný profil ukazuje jméno, zájmy, hodnocení a historii pořádaných veřejných akcí (B-013, PO 4. 11.).
>
> Přátelé (PO 10. 11.) jsou B-017, B-014 na ně navazuje: nastavení viditelnosti přijde po přátelství.

> Přátelství už existuje (B-017), takže viditelnost má i okruh přátel (#64, PR #513).

- U každého z polí `photo` (fotka), `bio` (O mně) a `pastEvents` (navštívené akce) volba v Upravit profil, okruhy jsou vnořené:
  - `everyone` („Všichni“): kdokoli, i nepřihlášený,
  - `friends` („Přátelé a organizátoři“): přátelé (B-017) a organizátoři akcí, na které se hlásím,
  - `organizers` („Jen organizátoři“): jen organizátoři akcí, na které se hlásím (čekající nebo schválená přihláška),
  - `nobody` („Jen já“): nikdo kromě mě.
- Výchozí: fotka a bio `everyone`, navštívené akce `friends`. Navštívené akce dřív cizí neviděl nikdo (#179), proto se stávajícím účtům s `everyone` migrací přepnou na `friends`; kdo nastavení změnil, tomu zůstane.
- Filtrování dělá **backend** v `GET /api/users/:id` (`canSee` v modulu `user`): pole, které návštěvník vidět nesmí, přijde jako `null`. Jméno je veřejné vždy, takže ho organizátor akce, na kterou se uživatel hlásí, vidí taky.

**Hotovo, když:**

- [x] Testy: cizí návštěvník nevidí pole s `organizers`; organizátor akce s přihláškou ho vidí; přítel vidí pole s `friends`, ale ne s `organizers`.

---

### B-016 Potvrzení věku 18+ a souhlasy při registraci

`US-04, F-65` · FS · S · závisí na: B-010, B-081

**Cíl:** Registrace má potvrzení věku a souhlasy podle US-04. Ve sprintu 2 není (PO 19. 10.).

- Do registrace přidej zaškrtnutí „Je mi 18 let“ a souhlas s podmínkami a zpracováním údajů (odkazy na stránky z B-081).
- Bez zaškrtnutí registrace neprojde (FE i BE); uloží se `ageConfirmedAt` a `termsAcceptedAt` (pole z B-003).
- Účty založené před touto změnou dostanou při dalším přihlášení výzvu k potvrzení.

**Hotovo, když:**

- [ ] Test: registrace bez souhlasu selže i přímým voláním API.

---

### B-015 Změna hesla a e-mailu

`US-05` · FE · S · závisí na: B-012

- Na stránce profilu sekce „Účet“: změna hesla (staré + nové, stejná pravidla síly) a změna e-mailu (nový platí až po ověření) přes BetterAuth API.

**Hotovo, když:**

- [ ] Po změně e-mailu přijde ověřovací odkaz na nový e-mail a do ověření platí starý.

---

### B-017 Přátelé

`US-22` · FS · M · závisí na: B-013, B-044

**Cíl:** Aplikace lidi i propojuje: uživatel se spojí s lidmi, které zná, a vidí, kam chodí (PO 10. 11., sprint 4).

> Koncept a texty schválí refinement 16. 11.; body s [návrh] jsou předpoklad týmu. Datový model je zatím návrh v `docs/datovy-model.md`.

- Veřejný a osobní profil (PO): veřejný profil (`/uzivatele/:id`, B-013) vidí kdokoli; přítel navíc vidí akce, na které uživatel jde. Co dalšího vidí jen přátelé, rozhodne refinement (navazuje B-014).
- Na veřejném profilu „Přidat do přátel“; žádost přijde jako upozornění (B-044) a jde přijmout nebo odmítnout. [návrh] Přítele jde odebrat.
- Sekce „Lidé, které znám“ se seznamem přátel a čekajících žádostí.
- U přítele vidím jeho nadcházející akce: jen veřejné a ty, které bych viděl i sám (ne soukromé ani jen pro členy cizí skupiny).

**Hotovo, když:**

- [ ] Testy: žádost, přijetí, odmítnutí; nepřítel akce neuvidí; soukromá akce se příteli neukáže.

**Jak je to hotové (#307), backend:** model `Friendship` s unikátním `pairKey` (jedna dvojice v databázi), modul `friendship` s pravidly jako čistými funkcemi (`decideRequest`, `decideReject`, `decideRemove`, `friendshipState`) a API `GET /api/friends`, `POST` / `PATCH { status: rejected }` / `DELETE /api/friends/:userId`. Veřejný profil posílá přihlášenému `friendship` a příteli `upcomingEvents` (nejvýš 3, jen akce, které by viděl i sám). Odmítnutí je tiché, zrušit žádost jde i po odmítnutí (18. 11.). Upozornění doplní #86. Podrobnosti v `apps/backend/src/modules/friendship/README.md`.
**Frontend (#307, Figma sekce „Přátelé (#307)“ na stránce Účet):** feature `friends`. Na veřejném profilu `/uzivatele/:id` blok podle B-07 · Stavy (nepřihlášený → přihlášení a zpět, Přidat do přátel, Žádost odeslána + Zrušit žádost, Posílá ti žádost + Odmítnout / Přijmout žádost, Jste přátelé + Odebrat z přátel s potvrzením B-07h) nahoře v levém sloupci a „Kam jde“ nahoře v pravém; ostatním „Kam chodí, vidí jen přátelé.“, na vlastním profilu sekce není. Profil se cachuje i podle přihlášeného. V Můj profil náhled „Lidé, které znám“ pod pásem (nejvýš 2 příchozí žádosti, odeslané jako odkaz, 4 přátelé na mobilu a 6 na desktopu, odkazy jen když je co dalšího vidět). Celý seznam na `/profil/pratele` s čipy Přátelé / Žádosti (`?tab=pratele|zadosti`, výchozí Žádosti, když nějaká čeká) a hledáním podle jména bez diakritiky.

---

# Fáze 2 – Akce a objevování

### B-020 Model akce

`US-11, US-13, US-15, US-18` · BE · M · závisí na: B-002, B-003

**Cíl:** Jeden model akce pro akce jednotlivců i skupin.

Prisma model `Event`:

- `title`, `description?`, `activityId`, `startsAt`, `endsAt?`, `lat`, `lng`, `address`, `localityId`
- `minParticipants`, `maxParticipants?` (prázdné = bez omezení, PO 26. 11., #424), `price?` (Kč, celé číslo), `level?` (začátečník / pokročilý / všichni), `equipment?`
- `approvalMode` (`open` výchozí / `approval`), `visibility` (`public` / `private` / `members`)
- `organizerUserId` (zakladatel), `groupId?` (akce skupiny, B-055)
- `status` (`published` / `cancelled` / `hidden` / `deleted`), `cancelReason?`, `cancelledAt?`
- `promotedUntil?` (topování, B-073)

Doménová logika (čistá funkce + testy): `approvedCount`, `missingToMin = max(0, min - approved)`, `freeSpots = max - approved`, `isFull`, `isPast`.

**Hotovo, když:**

- [ ] Unit testy výpočtů kapacity včetně hraničních hodnot (0 schválených, plno, nad minimem).

---

### B-021 Založení akce – API

`US-11` · BE · M · závisí na: B-020, B-011

- `POST /api/events` za `VerifiedUserGuard`. Organizátor = přihlášený uživatel (ze session, ne z těla požadavku).
- Validace DTO: povinné název, aktivita, místo, začátek, min, způsob přihlašování; max je nepovinné (#424); `min ≥ 1`, vyplněné `max ≥ min`, `startsAt` v budoucnosti.
- Počet aktivních akcí není omezený.
- Odpověď obsahuje `shareUrl` (absolutní URL detailu na FE).

**Hotovo, když:**

- [ ] Testy validací (min 0, max < min, datum v minulosti) a toho, že organizátor se nedá podvrhnout.

---

### B-022 Založení akce – formulář

`US-11` · FE · M · závisí na: B-021, B-004

- Stránka `/akce/nova`: povinná a nepovinná pole podle US-11, výběr místa mapou (B-004, režim výběru) + textová adresa, volba způsobu přihlašování (výchozí „Bez schválení“) a viditelnosti s krátkým vysvětlením.
- Lokalita, adresa a špendlík (#147, #303, PR #295): výběr návrhu adresy posune špendlík a doplní lokalitu. Umístění špendlíku dohledá adresu a lokalitu. Ručně zadanou adresu lze nahradit až po potvrzení návrhu. Obecná shoda s městem zachová vybraný obvod. Volba lokality sama ponechá adresu i existující špendlík. Při větší vzdálenosti nabídne přesun špendlíku do středu lokality. Q14 rozhodl PO 26. 11.: adresa se zadává jednou a lokalita se z ní odvodí. Ve formuláři je adresa první, pak mapa a pod nimi jen řádek „Lokalita pro vyhledávání: Praha 8 · Změnit“. Výběr lokality se ukáže jen tehdy, když ji nejde určit, nebo po „Změnit“.
- Klientská validace stejná jako na BE, chyby pod polem, tlačítko s pending stavem (DESIGN.md › Forms).
- Časy začátku a konce (#200): `Input` z kitu, 24hodinový textový vstup. Přijme `9:00`, `09:00`, `9.00`, `900` a `0900`; na blur a před odesláním normalizuje na `09:00`. Neplatný/neúplný čas ponechá viditelný s chybou pod polem. Konec je nepovinný, dřívější konec znamená následující pražský den; porovnání až po normalizaci. Platný začátek 00:00–04:59 ukáže nezakazující upozornění.
- Po zveřejnění přesměruj na detail a nabídni „Sdílet odkaz“ (kopírování do schránky + Web Share API na mobilu).
- Stav „neověřený“ ve formuláři se odstraní (PO 4. 11., B-011): neověřený se nepřihlásí a neověřené session se při nasazení smažou.

**Hotovo, když:**

- [ ] Formulář jde celý vyplnit na mobilu (375 px) včetně výběru místa.

---

### B-023 Veřejný výpis akcí – API s filtry

`US-02` · BE · M · závisí na: B-020

- `GET /api/events` bez přihlášení. Parametry: `q` (název), `localityId` nebo `lat,lng,radiusKm` nebo `bbox` (výřez mapy – „Hledat v této oblasti“), `dateFrom`, `dateTo` (rozsah, oba včetně), `activityId[]`, `categoryId[]` (celá kategorie = všechny její aktivity, i nově přidané), `capacity` (obsazenost: `free` = jen akce, které nejsou plné, `missing` = jen akce s `missingToMin > 0`; změna 23. 10. z `missingOnly`), `sort` (`date` výchozí / `distance`), stránkování. `activityId[]` a `categoryId[]` se sčítají (OR).
- `GET /api/events/facets` – stejné filtry kromě typu aktivity, vrací počty akcí po kategoriích a aktivitách pro výběr typu aktivity. Pokud se nevejde do sprintu, FE počty skryje.
- Vrací jen `status = published`, `visibility = public`, `startsAt > now` (bez `past`, viz níže). Nevrací soukromé a „jen pro členy“.
- `past=true` (#61, filtr Proběhlé na `/akce`): místo nadcházejících akce, které proběhly – po `endsAt`, bez konce po konci dne v Praze (#272, `event-over.ts`, stejné pravidlo jako detail, stránka skupiny, profil a hodnocení) – od nejnovější, každá s průměrem hodnocení akce (`rating`). Zrušené nikdy: nekonaly se, vidí je jen ten, koho se týkají (Moje › Akce › Proběhlé, #367). Kombinuje se s ostatními filtry; FE s ním neposílá rozsah termínu ani obsazenost.
- Každá položka: aktivita, název, termín, místo (lat/lng + adresa), `missingToMin`, `freeSpots`, `isFull`, organizátor (osoba nebo skupina), `isPromoted`.
- `GET /api/events/map` – stejné filtry, odlehčené body pro mapu (bez stránkování, limit 500).
- Stav po #57: `q` hledá v názvu, názvu aktivity a `Activity.keywords` bez diakritiky (všechna slova); `lat`+`lng` je bod pro `distanceKm` a `sort=distance`, `radiusKm` (1–100) okruh kolem něj. Databáze předfiltruje obdélníkem, přesnou vzdálenost, hledání a řazení dělá služba před limitem 200 (jako obsazenost). Stránkování ani `/events/map` zatím nejsou; FE ukáže „Víc než 200 akcí“. Známé omezení: hledání (`q`) databáze neumí, služba prochází jen 2000 nejbližších termínů v lokalitě (u celého Česka v celé ČR, `SCAN_LIMIT`), takže při větším počtu akcí shodu s pozdějším termínem nenajde. Řešením je fulltext v databázi (sloupec bez diakritiky nebo `unaccent`).

**Hotovo, když:**

- [ ] Testy, že proběhlé, zrušené, soukromé a members-only akce se ve výpisu neobjeví.
- [x] Řazení podle vzdálenosti funguje vůči zadanému bodu.
- [ ] Test, že `categoryId` vrátí akce všech aktivit kategorie a `capacity=free` jen akce, které nejsou plné, `capacity=missing` jen akce, kterým chybí lidé.

---

### B-024 Seznam akcí s filtry

`US-02` · FE · M · závisí na: B-023

- Stránka `/akce`: seznam (karty jsou tu správně – položky seznamu), filtry, řazení. Design: Figma, stránka „Seznam akcí“, obrazovky A-02, A-02a–c (filtry) a A-02d; wireframy se stejnými čísly.
- Filtry jako čipy, čip ukazuje hodnotu (např. „Praha 4“, „20.–26. 10.“). Desktop: lišta přes celou šířku nad seznamem a mapou, klik otevře popover. Mobil: čipy plovou nahoře přes mapu, klepnutí otevře spodní panel.
  - **Lokalita** – výběr z číselníku (B-002).
  - **Termín** – rozsah od–do s kalendářem a rychlými volbami Dnes / Zítra / Tento víkend / Příštích 7 dní. Minulost nejde vybrat.
  - **Typ aktivity** – dvě úrovně (kategorie › aktivita), zaškrtnutí kategorie vybere celou, pole „Hledat aktivitu“ hledá v aktivitách. U položek počty akcí (`/api/events/facets`).
  - **Jen s volným místem** – přepínač (čip zap/vyp), výchozí vypnutý: vidět jsou i plné akce se štítkem „Plno“, zapnutý skryje plné akce ze seznamu i z mapy (`obsazenost=volna`, API `capacity=free`). Hledajícího zajímá, jestli se na akci dostane, ne jestli je naplněné minimum (Q9, tým 14. 11., #305). „Chybí lidé“ (`obsazenost=chybi`, `capacity=missing`) se ve filtru nenabízí; nastavuje ho rychlý výběr „Tady chybíš“, „Zobrazit všechny“ pod sekcí „Tady chybíš“ na úvodní stránce a prázdné Moje akce. Čip ho pak pojmenuje „Chybí lidé“ (zapnutý) a vypnutím ho zruší. Dřív (20.–23. 10.) jedna volba Všechny / Volná místa / Chybí lidé.
  - **Zrušit vše** – jen když je aktivní filtr.
  - Čip **Další** (cena, úroveň) je Nice to have – dokud není hotový, nezobrazuje se.
- Stav filtrů v URL (`?q=&lokalita=&od=&do=&kategorie=&aktivita=&obsazenost=volna|chybi`), aby šel sdílet. `chybi` zůstává platné kvůli „Tady chybíš“ a dřív sdíleným odkazům (#305).
- Přihlášenému se předvyplní domovská lokalita a v typu aktivity „Moje zájmy“ z profilu; obojí jde změnit.
- Tři stavy seznamu: načítání (skeleton), prázdno (jedna věta), chyba s možností zkusit znovu. Prázdná lokalita ukáže pod větou pět nejbližších akcí se stejnými ostatními filtry a vzdáleností (#299, DESIGN.md › An empty locality).

**Hotovo, když:**

- [ ] Test komponenty pro všechny tři stavy (vzor `QuackList.test.tsx`).
- [ ] Výběr celé kategorie a jednotlivých aktivit se propíše do URL a po obnovení stránky drží.

---

### B-025 Mapový pohled akcí

`US-02` · FE · M · závisí na: B-024, B-004

- Mapa je součást `/akce`, žádná samostatná cesta ani položka navigace. Filtry z B-024 platí pro seznam i mapu.
- **Desktop:** seznam vlevo, mapa vpravo (A-02d). Najetí na kartu zvýrazní špendlík.
- **Mobil:** jedna obrazovka (A-02). Mapa přes celou výšku, dole vysouvací panel se seznamem: výchozí stav ukazuje počet akcí a první kartu, vytažený panel je seznam, tlačítko „Mapa“ ho stáhne.
- Akce jako špendlíky, zvýrazněné = chybí lidé.
- Topované akce (až bude B-073) mají odlišený špendlík.

**Hotovo, když:**

- [ ] Vytažení a stažení panelu na mobilu zachová filtry i pozici mapy.

**Mimo rozsah:** náhled po klepnutí na špendlík, shluky a „Hledat v této oblasti“ (B-029).

---

### B-029 Interaktivní mapa a hledání podle názvu

`US-02` · FE · M · závisí na: B-025

**Cíl:** Doplňky stránky `/akce`, které nejsou ve sprintu 2 (sprint 3).

- Klepnutí na špendlík otevře náhled (název, termín, kolik chybí, krátký popisek) s proklikem na detail (A-03a, #56).
- Blízké akce se shlukují do bubliny s počtem (klepnutí přiblíží), např. Leaflet.markercluster.
- Po posunu mapy tlačítko „Hledat v této oblasti“ (parametr `bbox`).
- Hledání (`q`) podle názvu i klíčových slov aktivity (`Activity.keywords`) není hlavní prvek: desktop vpravo v liště filtrů, mobil lupa v hlavičce (#57).
- Okolí zvolené lokality +10 / 25 / 50 km (bounding box / vzdálenost ze souřadnic katalogu, BE rozšíří where-builder z B-023).
- Řazení podle vzdálenosti od středu zvolené lokality; vzdálenost na kartě akce.
- Řazení „Nejbližší termín“ (výchozí) / „Nejmenší vzdálenost“ od středu zvolené lokality (Figma A-02j); bez zvolené lokality (celé Česko) jen termín.
- „Všechny akce“ = výchozí lokalita bez okolí; zapnuté okolí (+10/25/50 km) platí pro všechny záložky (tým 4. 11.).
- Pole hledání má placeholder „Hledat akci nebo aktivitu“.

**Hotovo, když:**

- [x] Při 500 bodech je mapa čitelná díky shlukům.
- [x] Hledání najde akci podle názvu i klíčového slova aktivity bez ohledu na velikost písmen a diakritiku.
- [x] Testy where-builderu pro okolí.

---

### B-026 Detail akce a sdílený odkaz

`US-03` · FS · M · závisí na: B-023

- `GET /api/events/:id` bez přihlášení. Vrací i soukromé akce (soukromá = dostupná přes odkaz). Members-only akce (rozhodnuto 4. 11., upřesněno v review #215): nepřihlášenému vrací 401 `UNAUTHENTICATED` a FE ho pošle na přihlášení s návratem na akci (B-012); přihlášenému nečlenovi 403 `MEMBERS_ONLY` jen s `groupId` – žádný údaj o akci (název, čas, místo, účastníci) ani o skupině navíc; FE si skupinu načte z `GET /api/groups/:id` (B-052, ten je veřejný) a ukáže stránku s cestou do skupiny (A-05i). Zrušenou akci vrací se štítkem a důvodem; `hidden`/`deleted` vrací 404. Totéž 403 vrací i přihlášení, odhlášení a správa akce, které detail načítají nejdřív (Swagger v `events.controller.ts`, #70).
- Proč 403 s `groupId` a ne 404 (review #215): odkaz na akci jen pro členy pošle nečlenovi člen skupiny, a 404 by z něj udělal slepou uličku bez cesty do skupiny (A-05i). Prozradí se jen to, že akce s tímhle `id` existuje a která skupina ji pořádá. `id` je `cuid`, takže akce nejde hádat ani procházet, a skupina je veřejná (stránka skupiny i `GET /api/groups/:id` bez přihlášení). Nepřihlášený nedostane ani `groupId`. Bezpečnostní audit (#172, PR #223) tenhle případ neřeší; kdyby nález přibyl, platí audit.
- „Kdo jde“ bez jmen (Figma A-05, A-05a–c; review #215): kdo jména nevidí, dostane sekci „Kdo jde · N z M“ jen s počtem a jednou větou, kdy jména uvidí – „Jména uvidíš, až budeš na akci.“, u čekající žádosti „Jména uvidíš, až tě organizátor schválí.“ Bez seznamu jmen a avatarů. Mění test v `EventDetailView.test.tsx`, který dnes hlídá, že se sekce neukáže (#195).
- Jména přihlášených (`participants`) vrací API jen organizátorovi, uživateli se schválenou účastí a u akce skupiny aktivním členům a správcům skupiny (PO 28. 10., #174). Rozhoduje server podle session, nikdy podle požadavku. Ostatní dostanou `participants: null` a vidí jen obsazenost („Chybí ještě X“ / „N volných míst“ / „Plno“): návštěvník, přihlášený bez účasti, čekající žadatel, kdo se odhlásil nebo byl odebrán či zamítnut, a čekající nebo zablokovaný člen skupiny. Sekce „Kdo jde“ jim ukáže jen počet a větu, kdy jména uvidí (níž).
- FE stránka `/akce/:id`: název, aktivita, popis, mapa (jeden bod), termín, cena, úroveň, organizátor (osoba nebo skupina, proklik), způsob přihlášení, počet přihlášených, „Chybí ještě X“ / „N volných míst“ / „Plno“, štítek „Zrušeno“ s důvodem, tlačítko „Sdílet odkaz“.
- Open Graph meta (titulek, termín) pro hezký náhled ve WhatsAppu.
- Odkaz se otevře rovnou na detailu, bez přihlašovací obrazovky. Výjimka: akce jen pro členy nepřihlášeného pošle na přihlášení a po něm zpátky na akci (401 výš).

**Hotovo, když:**

- [ ] Testy BE pro každou roli: jména dostane organizátor, schválený účastník a u akce skupiny členové a správci; návštěvník, přihlášený bez účasti, čekající žadatel, odhlášený, odebraný ani čekající člen skupiny ne; members-only nepřihlášenému = 401, přihlášenému nečlenovi = 403 jen s `groupId`.
- [ ] Test FE: bez jmen sekce „Kdo jde“ s počtem a větou, kdy jména uvidí, bez jmen; members-only nepřihlášeného přesměruje na přihlášení s návratem na akci.

---

### B-027 Úvodní stránka s lokalitou podle IP

`US-01` · FS · M · závisí na: B-023, B-026

- Výchozí lokalita na `/`, `/akce` a `/skupiny` (tým 28. 10., #55): domovská lokalita z profilu → jinak odhad podle IP → když selže, **celé Česko** (ne Praha). „Zrušit vše“ zruší všechny filtry včetně lokality a vrátí výchozí.
- `GET /api/geo/locality` – výchozí lokalita: domovská z profilu, jinak odhad podle IP (Q2), jinak `null` = celé Česko; `source` říká odkud (`home` / `ip` / `none`). IP ani výsledek se **neukládají** (ani do logů), odpověď má `Cache-Control: private, no-store`. IP je Express `request.ip` (#299): za proxy stagingu (`TRUST_PROXY_HOPS=1`) adresa, kterou viděla proxy, ne hlavička, kterou může poslat klient.
- Odhad: tabulka českých rozsahů z DB-IP „IP to City Lite“ (CC BY 4.0) přiřazených k městům katalogu, v repu `modules/geo/data/ip-localities-cz.txt`; obnoví ji `pnpm backend geo:build` (DB-IP vydává jednou měsíčně). Zdroj je uvedený v Ochraně osobních údajů. Řádky DB-IP širší než /40 (IPv6) a /16 (IPv4) build vynechá ještě před slučováním (`isCoarseRange`, `tableRanges`, #299, review #321 – sloučené jemné bloky města zůstanou): DB-IP je umístí do sídla poskytovatele, takže by celý blok dostal jedno město (2a07:bc0::/29 → Police nad Metují); pro ně platí celé Česko. Mobilní sítě s rozsahy /24 tím nechytí – proto:
- Odhad nikdy nevyprázdní výpis (#299): čip „Praha · odhad“ s ×, které jedním klepnutím ukáže celé Česko; lokalita bez akcí ukáže nejbližší akce se vzdáleností (/akce: `EmptyEvents`, `GET /api/events?lat&lng&sort=distance`; `/`: `GET /api/home` vrátí `isWidened` a sekce z 30 nejbližších akcí, když v lokalitě není nic, kam se dá přidat; `hasLocalityEvents` říká, jestli tam není vůbec nic, nebo jen plné či vlastní akce – podle toho úvodní stránka napíše „žádná akce není“, nebo „není akce, kam se dá přidat“). Celé Česko vybrané na úvodní stránce (jen volba, ne záloha po neúspěšném odhadu) posílá `wholeCountry=true`, aby ho API nenahradilo domovskou lokalitou; čip jmenuje lokalitu z odpovědi API (review #321). Nejbližší akce hledá `EventsService.getPublicEvents` s bodem a `sort: 'distance'` jako /akce, nejdřív do 100 km, pak celá ČR; když se nedá přidat ani na ně, `isWidened` zůstane true se sekcemi prázdnými a stránka to řekne. „Zobrazit všechny“ rozšířené sekce vede na /akce s okolím, do kterého se vejdou její karty. Potvrzení panelu lokality beze změny odhad neuloží jako volbu.
- Ruční volba lokality se pamatuje jen v prohlížeči (`localStorage`), bez registrace; „Zrušit vše“ ji zapomene.
- Stránka `/` podle Figmy A-01 / A-01d (návštěvník) a A-01p / A-01pd (přihlášený): pás s panelem „Teď chybí jeden“, sekce Tady chybíš, Jak to funguje, Tento víkend, Kousek od tebe, O tyhle akce je zájem, Od dobře hodnocených organizátorů, Tyhle skupiny rozšiřují partu, výzva „Nic pro tebe?“ (#182). Pravidla v `docs/ux-audit.md` › Úvodní stránka:
  - akce se ukáže jen v první sekci, kam patří (panel nahoře je první);
  - akce jen pro členy na úvodní stránce nikdy nejsou;
  - „Od dobře hodnocených“ = organizátor nebo skupina s průměrem aspoň 4,5 z nejméně 3 hodnocení (pravidla průměru v B-060);
  - „Tyhle skupiny rozšiřují partu“ (PO 4. 11.): aktivní skupiny v okolí s nadcházející akcí, do kterých se dá přidat (veřejné) nebo požádat o členství (neveřejné), řazené podle nejbližší akce skupiny;
  - „Podle tvých zájmů“ jen pro přihlášeného: podle akcí, na kterých byl, nebo zájmů v profilu, jinak náhodný výběr.
- Nepoužívej layout hero + tři karty (DESIGN.md).
- API (#182): `GET /api/home?localityId=` vrací sekce už vybrané a seřazené (klíče `highlight`, `missing`, `weekend`, `interests`, `nearby`, `popular`, `wellRated`, `groups`), prázdné vynechá. Lokalita: `localityId` → domovská z profilu → celé Česko; městská část bere akce i skupiny z celého města („v okolí Prahy 3“, A-01pd), jen „Kousek od tebe“ měří od středu městské části; odhad podle IP (#55) se doplní v `resolveHomeLocalityId`. Jen akce, kam se dá ještě přihlásit (ne plné); „Od dobře hodnocených“ nejvýš jedna akce od organizátora; přihlášený nedostane vlastní akce ani ty, kde už má místo nebo žádost nebo kde ho organizátor zamítl či odebral (nová žádost nejde), ani skupiny, kde už je. Limity podle Figmy A-01d: panel 1, ostatní sekce 3. UI (#182): `/` bere sekce jen z `GET /api/home` (ne z `GET /api/events?sort=popular`), `?lokalita=` na `/` pošle `localityId` (do #55); přihlášený má sekce jako rychlé výběry „Pro tebe“ a odpověď je čerstvá 15 minut, aby se náhodný výběr „Podle tvých zájmů“ po návratu do okna nepřeházel (přihlášení na akci ji obnoví).

**Hotovo, když:**

- [x] Test: služba při chybě geolokace vrátí celé Česko; přihlášený s domovskou lokalitou dostane ji.
- [x] Testy prázdné lokality a předvyplněného filtru (#299): nejbližší akce na /akce i na `/`, čip odhadu, potvrzení beze změny, `request.ip`, hrubé rozsahy.
- [ ] Odhad ověřený na stagingu (#299): `curl` v popisu PR, spustí tým.

---

### B-028 Úprava a zrušení akce

`US-13` · FS · M · závisí na: B-022, B-026

- `PATCH /api/events/:id` jen pro organizátora, u akce skupiny i pro jejího správce (`canManageEvent`, B-055) a jen do začátku akce. Maximum nejde snížit pod počet schválených.
- `POST /api/events/:id/cancel` s povinným důvodem → `status = cancelled`. Akce zmizí z výpisu, přes odkaz má štítek „Zrušeno“.
- Aplikace akci sama neruší ani při nenaplnění minima.
- Změna termínu nebo místa a zrušení vyvolá doménovou událost pro e-maily (odesílání doplní B-041).
- FE: úprava stejným formulářem jako B-022, zrušení v dialogu s polem pro důvod (tlačítko `destructive`).

**Hotovo, když:**

- [ ] Testy: cizí uživatel 403, úprava po začátku 400, snížení max pod schválené 400.

---

# Fáze 3 – Účast

### B-030 Model účasti

`US-06, US-12, US-14` · BE · S · závisí na: B-020

- Prisma model `Participation`: `eventId`, `userId`, `status` (`pending` / `approved` / `rejected` / `withdrawn` / `removed`), `message?`, `attendedAt?`, časové značky. Unikátní dvojice `eventId + userId`.
- Výpočty kapacity z B-020 počítají jen `approved`.

**Hotovo, když:**

- [ ] Migrace a test unikátnosti.

---

### B-031 Přihlášení, žádost a odhlášení – API

`US-06` · BE · M · závisí na: B-030, B-011

- `POST /api/events/:id/participation` (`VerifiedUserGuard`), volitelně `message`:
  - `approvalMode = approval` → `pending`
  - `approvalMode = open` → rovnou `approved`
- `DELETE /api/events/:id/participation` – stažení žádosti nebo odhlášení, jen před začátkem akce. Místo se uvolní.
- Pravidla: dvakrát ne, na plnou akci ne (`EVENT_FULL`), na zrušenou/proběhlou ne. Members-only jen pro členy.
- Organizátor (u akce skupiny i její správce) není účastníkem automaticky, ale na vlastní akci se přihlásit smí; jeho přihláška je rovnou `approved` i u akce se schvalováním a počítá se do kapacity (Q12).
- Kontrolu kapacity a zápis dělej v jedné transakci (dva lidé o poslední místo).

**Hotovo, když:**

- [ ] Testy všech pravidel včetně souběhu o poslední místo.

---

### B-032 Přihlášení na akci – UI v detailu

`US-06, US-04` · FE · M · závisí na: B-031, B-026, B-012

- V detailu akce jedno primární tlačítko podle stavu:
  - nepřihlášený: „Přihlásit se na akci“ → login/registrace s `redirect` zpět
  - neověřený: stav se odstraní (B-011 – neověřený se nepřihlásí, neověřené session se při nasazení smažou)
  - akce se schvalováním: „Poslat žádost“ (dialog s nepovinnou zprávou) → „Čeká na schválení“ + „Stáhnout žádost“
  - akce bez schvalování: „Přijdu“ → „Jdu“ + „Odhlásit se“
  - plno: „Plno“ (disabled); od PO-08 (#547) dostane přihlášený uživatel místo toho „Čekat na místo“, od QA-A008 i návštěvník (přes přihlášení, po něm se rovnou zařadí do pořadí); „Plno“ zůstává tomu, kdo akci spravuje
  - vlastní akce: „Spravovat akci“ a vedle něj „Přijdu“ / „Odhlásit se“ (organizátor se může přihlásit, nemusí)
- Po akci invaliduj query detailu a „Mých akcí“.

**Hotovo, když:**

- [ ] Testy komponenty pro všechny stavy tlačítka.

---

### B-033 Správa účastníků – API

`US-12` · BE · M · závisí na: B-031

- `GET /api/events/:id/participants` – organizátor vidí čekající (s profilem a zprávou) a schválené.
- `POST /api/events/:id/participants/approve` a `/reject` s polem `userIds[]` (jednotlivě i hromadně). Schválit nad kapacitu nejde – celé hromadné schválení selže s `EVENT_FULL`, nic se nezmění.
- `POST /api/events/:id/participants/:userId/remove` → `removed`.
- Oprávnění: organizátor akce, u akce skupiny i její správci (`canManageEvent`, B-055).

**Hotovo, když:**

- [ ] Testy: hromadné schválení nad kapacitu, cizí uživatel 403.

---

### B-034 Stránka správy akce

`US-12, US-13` · FE · M · závisí na: B-033, B-028

- `/akce/:id/sprava` jen pro organizátora: záložky **Žádosti** (schválit / zamítnout, hromadný výběr), **Účastníci** (odebrat s potvrzením), **Upravit**, **Zrušit akci**.
- Místo pro „Zpráva účastníkům“ (B-042), „Evidence docházky“ (B-072) a „Topovat akci“ (B-073).

**Hotovo, když:**

- [ ] Tři stavy seznamu u žádostí i účastníků.

---

### B-035 Moje akce

`US-07` · FS · M · závisí na: B-031

> Sprint 4 (PO 10. 11.): sekce „Moje“ ukazuje akce i skupiny (B-056) a zakládání, správa a schvalování členů fungují u akcí i skupin stejně (issue „Moje: akce i skupiny“).

- `GET /api/me/events?tab=attending|organizing|past`
  - **Přihlášen:** `approved` + `pending` (i vlastní akce, pokud se na ni organizátor přihlásil)
  - **Pořádám:** moje akce + akce mých skupin (po B-055)
  - **Proběhlé:** akce po skončení, kde jsem měl schválené místo (i zrušené); pořádané akce ne (#367)
- FE `/moje-akce`: záložky, u akce stav mé účasti a termín, řazeno od nejbližší (proběhlé od nejnovější). Z pořádané akce odkaz na správu.
- **Jak je to hotové (#304, Figma C-01, C-02, C-01d, C-02d):** sekce „Moje“ s akcemi i skupinami. `/moje/akce` má v pásu záložky Akce / Skupiny s počty, pod pásem čipy Přihlášen / Pořádám (`?tab=prihlasen|poradam`, výchozí podle #188). Obsah čipů je stejný jako dřív v záložkách. `/moje-akce` přesměruje na `/moje/akce` (s `?tab`). „Moje“ v navigaci vede na `/moje`, které otevře Akce, nebo Skupiny, když čekají jen žádosti o členství (`initialMySection`). V navigaci „Moje“, ve spodní liště s ikonou záložky; pod Moje patří i založení, úprava a správa akce a skupiny. V Přihlášen je mezi Potvrzené a Zrušené sekce **Z mých skupin** (`GET /api/me/events?tab=groups`): nadcházející zveřejněné akce aktivních skupin, kde jsem aktivní člen (ne správce), veřejné nebo jen pro členy, na které se ještě můžu přihlásit (nemám místo ani žádost a pořadatel mě nezamítl ani neodebral – `NO_NEW_REQUEST_STATUSES`); pod nadpisem věta, že na ně zatím nejdu, karta má štítek obsazenosti a vede na detail; do počtů se nepočítá. V Moje (Přihlášen, Pořádám, Z mých skupin) ukazuje karta akce skupiny pod názvem skupinu (Figma Karta akce › Skupina); jinde (/akce, úvod, stránka skupiny) zatím ne – to by byla nová story pro PO. Hlavní tlačítko „Založit akci“. Tmavý režim se pro nové obrazovky nekreslí (PO). Původní Moje akce: Figma „Archiv – v6 (do 13. 11.)“.
- **Proběhlé (#367, Figma C-06, C-06d):** třetí čip Přihlášen / Pořádám / **Proběhlé** (`?tab=probehle`, `GET /api/me/events?tab=past`), od nejnovější, s počtem v čipu. Obsah se přestěhoval z Můj profil (rozhodnuto 18. 11.: profil = kdo jsem a koho znám, Moje = co dělám): karta s „Ohodnotit“, dokud jde akci hodnotit a uživatel ještě nehodnotil, po ohodnocení „tvoje ★ N“ (`myEventStars`), u hodnocení smazaného moderací ani jedno (`myRatingDeleted`, jde jen obnovit), zrušené „Zrušeno · Akce se nekonala“. Po uložení hodnocení se uživatel vrátí, odkud přišel, i po obnovení stránky (historie zůstává); jen když se není kam vrátit (odkaz z e-mailu v nové kartě), skončí na Proběhlé místo formuláře. Výchozí čip (#188) Proběhlé nikdy nevybere a do počtu na záložce Akce se nepočítají. Můj profil od té doby nemá Kam jdu, Pořádám, Proběhlé ani Moje skupiny. Známé omezení: každá záložka vrací nejvýš 200 akcí (`MY_EVENTS_LIMIT`); u Proběhlé, která roste, by po 200 akcích nejstarší zmizely a čip ukázal 200, pak přidat stránkování.

**Hotovo, když:**

- [ ] Testy rozřazení do záložek.

---

# Fáze 4 – E-maily

### B-040 Jednotná e-mailová šablona a notifikační služba

`US-08` · BE · M · závisí na: –

- Společný layout šablon v `core/email/templates/` (hlavička HobbyHub, patička, tlačítko „Zobrazit akci“). Upravit i existující `verify-email` a `reset-password`.
- `NotificationService` s metodami pro jednotlivé typy e-mailů; volá se z doménových událostí, ne přímo z controllerů. V dev režimu jde přes console mailer.
- Každý e-mail k akci obsahuje odkaz na akci.
- Odeslání neblokuje odpověď API (fronta / `setImmediate` / event emitter) a jeho chyba nerozbije akci uživatele.

**Hotovo, když:**

- [ ] Test, že selhání odeslání nezpůsobí chybu požadavku.

---

### B-041 E-maily při změnách účasti a akce

`US-08, US-12, US-13` · BE · M · závisí na: B-040, B-033, B-028

- **Účastník:** schválení, zamítnutí, odebrání z akce, změna termínu nebo místa, zrušení akce s důvodem.
- **Organizátor:** nová žádost o účast, odhlášení účastníka.
- Příjemci zrušení/změny = `approved` + `pending`.

**Hotovo, když:**

- [ ] Test pro každý typ: správní příjemci, správná šablona.

---

### B-042 Zpráva všem schváleným účastníkům

`US-12` · FS · S · závisí na: B-040, B-034

- `POST /api/events/:id/message` (organizátor) – předmět + text, odešle e-mail všem `approved`.
- FE: dialog ve správě akce. Limit 10 zpráv na akci za den (proti spamu).
- **Jak je to hotové (#176, podle oznámení skupin #194):** `GET/POST /api/events/:id/messages` (množné číslo jako `/announcements`). Poslat smí jen organizátor (ne správce skupiny, který akci spravuje) zveřejněné, nezrušené akce (`403 NOT_ORGANIZER`, `409 EVENT_CANCELLED`), nejvýš 10 zpráv na akci za pražský kalendářní den (`429 MESSAGE_LIMIT`, kontrola pod zámkem řádku akce). Předmět nejvýš 120, text nejvýš 2000 znaků. E-mail (Figma E-01 typ 7, přes `NotificationService` po zápisu) dostanou jen schválení účastníci kromě organizátora. Číst je smí jen ti, kdo vidí „Kdo jde“ (#174, `403 NOT_PARTICIPANT`), u zrušené akce zůstanou ke čtení. FE: „Napsat účastníkům“ ve správě akce (D-04, D-04d), sekce „Zprávy od organizátora“ na detailu (A-05c).

**Mimo rozsah:** chat u akce, odpovědi v aplikaci.

---

### B-043 Plánované e-maily

`US-08, US-09` · BE · M · závisí na: B-041

- Plánovač (`@nestjs/schedule`), každá úloha idempotentní (záznam o odeslání, aby po restartu nepřišel e-mail dvakrát).
- **Připomínka účastníkům** den před akcí.
- **Organizátorovi 48 a 24 h před akcí**, kolik lidí chybí do minima, s odkazy Sdílet / Topovat / Zrušit. Při naplněném minimu nepřijde.
- **Výzva k hodnocení** (#65, sprint 4): denní dávka ve 21:00 v pražském čase, všem `approved` a zakladateli akce (odkaz na hodnocení z B-060). Účastníkům „Ohodnoť akci“, organizátorovi „Ohodnoť účastníky“ (E-01 typy 11 a 12). Akce skončené po večerní dávce nebo bez `endsAt` (konec pražského dne) přijdou na řadu další večer. Výzvy jen k akcím ukončeným od aktivace evidované migrací a za posledních 48 hodin. Neúspěšná odeslání se opakují nejvýše třikrát celkem na příjemce a akci, potvrzená odeslání se evidují v `NotificationLog`. Zrušené, skryté a smazané akce a akce pod minimem se neposílají; příjemci a omezení doručení v `modules/notification/README.md`. Připomínky před akcí a chybějící lidé jsou mimo sprint 4.
- **Připomínky před akcí** (#405): účastníkům 24 až 20 h před začátkem, organizátorovi 48–44 a 24–20 h před začátkem jen pod minimem; stejný plánovač, `NotificationLog` a tři pokusy jako výzva k hodnocení. „Topovat akci“ jen s `PREMIUM_ENABLED` a jen u akce, kterou jde topovat (B-073). Podrobnosti v `modules/notification/README.md`.

**Hotovo, když:**

- [x] Testy výběru příjemců výzvy k hodnocení s fixním „teď“ (fake timers), hranic večerní dávky a lhůty hodnocení, změny času, obnovy po výpadku a evidence odeslání (#65). Připomínky před akcí a chybějící lidé zůstávají na později.
- [x] Testy oken připomínek a přehledu organizátora, naplněného minima, zrušených akcí, příjemců, jednorázového odeslání a opakování (#405).

---

### B-044 Centrum upozornění v aplikaci

`US-21` · FS · M · závisí na: B-041

**Cíl:** Uživatel vidí v aplikaci, co se stalo s jeho akcemi, skupinami a přáteli (PO 10. 11., sprint 4, #86).

> Seznam událostí a texty schválí refinement 16. 11.; body s [návrh] jsou předpoklad týmu. Datový model je zatím návrh v `docs/datovy-model.md`.

- Zvonek v hlavičce s počtem nepřečtených, centrum upozornění se seznamem od nejnovějšího.
- Upozornění je krátká zpráva („Na tvou akci se přihlásil…“) s proklikem na detail; po otevření je přečtené.
- [návrh] Události: nová přihláška nebo žádost na mou akci, schválení / zamítnutí, zrušení a změna akce, žádost o vstup do skupiny, nová akce skupiny, žádost o přátelství a její přijetí (B-017). Ke stejným událostem e-mail (navazuje na #177, `NotificationService`).
- Upozornění se zapíše ze stejné doménové události jako e-mail, chyba zápisu nerozbije akci uživatele.

**Hotovo, když:**

- [ ] Testy: správní příjemci pro každou událost, počet nepřečtených, cizí upozornění nejde přečíst.

---

# Fáze 5 – Skupiny

### B-050 Model skupiny a členství

`US-16, US-17` · BE · S · závisí na: B-002, B-003

- `Group`: `name`, `description?`, `imageKey?` (fotka nahraná jako soubor, #77), `activityId` (právě jedna), `localityId` (právě jedna), `type` (`public` / `closed`), `status` (`active` / `inactive`), `deactivatedAt?`.
- `GroupMember`: `groupId`, `userId`, `role` (`admin` / `member`), `status` (`pending` / `active` / `blocked`), `message?`. Unikátní dvojice.

---

### B-051 Založení, úprava a deaktivace skupiny

`US-16` · FS · M · závisí na: B-050, B-011

- `POST /api/groups` (`VerifiedUserGuard`), zakladatel se stane správcem. `PATCH` a `POST /:id/deactivate` jen správce.
- Skupina se nemaže ani neruší, jen **deaktivuje** (PO 19. 10.; v UI „Deaktivovat skupinu“, ne „Zrušit“, aby se to nepletlo se zrušením akce): `status = inactive`, `deactivatedAt`, skupina zmizí z hledání, nejde se do ní přidat, stránka skupiny ukazuje „Skupina už není aktivní“. Všem aktivním členům kromě správce, který deaktivoval, přijde e-mail „Skupina už není aktivní“ (E-01 typ 10); přihlášení na zrušené veřejné akce skupiny, kteří nejsou členy, dostanou e-mail o zrušení akce.
- Nadcházející akce skupiny se zruší s důvodem „Skupina už není aktivní“, proběhlé zůstanou v historii. Zrušení je ve stejné transakci jako deaktivace (B-055, #70).
- FE: formulář `/skupiny/nova`, úprava a deaktivace v dialogu s potvrzením (tlačítko `destructive`).

**Hotovo, když:**

- [ ] Test deaktivace: skupina je `inactive`, nejde se do ní přidat a nevrací se ve výpisu.

---

### B-052 Stránka skupiny a hledání skupin

`US-16` · FS · M · závisí na: B-051

- `GET /api/groups?q=&activityId=&localityId=` (veřejné i neveřejné skupiny jsou vidět), `GET /api/groups/:id` (i průměrné hodnocení skupiny s počtem, `rating`, pro všechny, #98).
- FE `/skupiny` (seznam s filtry, tři stavy) a `/skupiny/:id`: aktivita, lokalita, správci, počet členů, nadcházející akce (members-only akce jen členům), tlačítko členství (B-053).

**Mimo rozsah:** mapa skupin (F-29 v user stories není).

---

### B-053 Členství ve veřejné a neveřejné skupině

`US-17` · FS · M · závisí na: B-052

- Veřejná: `POST /api/groups/:id/join` → rovnou `active`.
- Pozastavený nábor (#606): správce zapne „Nenabíráme nové členy“; skupina není v katalogu ani v doporučeních, join vrací `409 GROUP_NOT_RECRUITING`, čekající žádosti zůstávají. Automatické pozastavení a pořadník skupiny mimo rozsah.
- Neveřejná: žádost s nepovinnou zprávou → `pending`; kterýkoli správce schválí / zamítne, žadatel dostane e-mail.
- Správce: odebrat člena, zablokovat (blokovaný nevidí akce skupiny, ani veřejné, a nemůže se znovu přidat), odblokovat (seznam Zablokovaní); zablokovat jde i žadatele o členství. Odebraný i zablokovaný dostane upozornění v centru a e-mail, který nejde vypnout (#63, PO 5. 12.).
- Člen: `POST /:id/leave` kdykoli (poslední správce nejdřív musí jmenovat jiného, viz B-054).
- FE: tlačítka na stránce skupiny, záložka **Členové** a **Žádosti** pro správce.
- **Oznámení členům (#194, vzor B-042):** `GET/POST /api/groups/:id/announcements`. Poslat smí jen správce aktivní skupiny, nejvýš 10 oznámení na skupinu za pražský kalendářní den (Figma D-08) (`429 ANNOUNCEMENT_LIMIT`, kontrola pod zámkem řádku skupiny). E-mail dostanou všichni aktivní členové včetně správců i autora (Figma D-08: „všem N aktivním členům“). Číst je smí jen aktivní členové a správci (`403 NOT_GROUP_MEMBER`), u deaktivované skupiny zůstanou ke čtení. FE: „Napsat členům“ ve správě (D-08), sekce „Oznámení“ na stránce skupiny (A-08e).

**Hotovo, když:**

- [ ] Testy: blokovaný se nepřidá, schvalovat smí jen správce.

---

### B-054 Jmenování správců

`US-16` · FS · S · závisí na: B-053

- Správce povýší člena na správce; správce se může role vzdát. Všichni správci mají stejná práva.
- Poslední správce se role vzdát ani odejít nemůže (`LAST_ADMIN`).

**Hotovo, když:**

- [ ] Test pravidla posledního správce.

---

### B-055 Akce skupiny

`US-18, US-12, US-13` · FS · M · závisí na: B-053, B-022, B-034

- Založení akce s `groupId` smí kterýkoli správce; aktivita předvyplněná a zamčená podle skupiny. Volba viditelnosti **veřejná** (`public`) / **jen pro členy** (`members`, vidí a hlásí se jen členové; PO 29. 10. jim říká „soukromé“, ale soukromá je v B-026 akce dostupná přes odkaz).
- U akce je jako organizátor uvedena skupina s proklikem.
- Oprávnění správy akce (úprava, zrušení, účastníci, zprávy, docházka, topování) rozšiř na **všechny správce skupiny** – jedna sdílená funkce `canManageEvent(user, event)` použitá všude. Výjimka je hodnocení účastníků (B-060): hodnotí jen zakladatel akce (`organizerUserId`), i u akce skupiny – byl tam a akci vedl (review #215).
- Členové dostanou e-mail o nové akci a hlásí se sami.
- Když skupina nenabírá nové členy (#606), formulář nové akce předvybere „jen pro členy“; správce to může změnit. Bez Plus předvybere „veřejná“, aby se akce jen pro členy zdarma nevyčerpala bez ptaní (#797).
- „Pořádám“ v Mých akcích obsahuje akce mých skupin.
- Při deaktivaci skupiny (B-051) se nadcházející akce skupiny zruší s důvodem „Skupina už není aktivní“ a standardními e-maily; proběhlé zůstanou beze změny.

**Hotovo, když:**

- [ ] Testy `canManageEvent` pro organizátora, správce skupiny a běžného člena.

---

### B-056 Moje skupiny

`US-17` · FS · S · závisí na: B-053

- `GET /api/me/groups` (`AuthenticatedUserGuard`): skupiny se stavem `active`, kde mám členství `active` nebo `pending`; u každé moje `role` a `status` členství. Řazení: čekající nahoře, pak podle názvu.
- FE `/skupiny`: pro přihlášeného záložky **Všechny** / **Moje** (`?tab=moje`). Filtry jen pro Všechny. V Moje sekce „Čeká na schválení“ a „Moje skupiny“, u správce popisek „Správce“.
- **Jak je to hotové (#304, Figma C-04, C-05, C-04d, C-05d):** moje skupiny jsou v sekci Moje › Skupiny (`/moje/skupiny`), stejný vzor jako Moje › Akce: čipy **Jsem členem** (moje čekající žádosti se štítkem „Čeká na schválení“ jako u akce, pak skupiny, kde jsem členem; karta vede na stránku skupiny) a **Spravuju** (pruh „N žádostí o členství čeká na schválení“, karta „N žádostí čeká“ vede na správu skupiny), `?tab=clen|spravuju`. Výchozí čip Spravuju, když tam čekají žádosti nebo když jen spravuju, jinak Jsem členem (`initialMyGroupsTab`). `GET /api/me/groups` vrací `pendingRequests` (jen u skupiny, kterou spravuju jako aktivní správce, jinak `null`). `/skupiny` záložky nemá, `/skupiny?tab=moje` přesměruje na `/moje/skupiny`. Hlavní tlačítko „Založit skupinu“. Žádosti o členství se schvalují stejně jako žádosti o účast: zamítnutí se ptá dialogem „Zamítnout žádost?“, u žádosti je čas odeslání a zpráva žadatele (#175), hlášky „Schváleno / Zamítnuto: jméno“.

**Hotovo, když:**

- [ ] Test: deaktivovaná skupina, zamítnuté a zablokované členství se nevrací; `pending` ano.

---

# Fáze 6 – Důvěra

### B-060 Hodnocení akce, organizátora a účastníka

`US-09` · FS · M · závisí na: B-031, B-043

- Model `Rating`: `eventId`, `userId`, `eventStars` 1–5, `comment?` (max 500 znaků), `organizerStars` 1–5 (obojí i `CHECK` v databázi, review #313), `deletedAt` (smazáno superadminem, B-063). Jedno hodnocení na uživatele a akci.
- Hodnocení účastníka organizátorem (PO 28. 10.): model `ParticipantRating`: `eventId`, `participantId` (s `eventId` cizí klíč na účast), `stars` 1–5 (i `CHECK` v databázi), `deletedAt`. Jedno na účastníka a akci, hodnotí jen organizátor akce – zakladatel (`organizerUserId`), i u akce skupiny, ne ostatní správci skupiny (výjimka z `canManageEvent` v B-055, review #215) – ne sám sebe, jen u proběhlé akce (`endsAt`, když chybí, `startsAt`) a jen `approved` účastníka: `decideParticipantRating` v `modules/rating/domain/participant-rating.ts`. `comment?` (max 500 znaků, `RATING_COMMENT_MAX_LENGTH`; PO 4. 11., dřív bez komentáře). Limit komentáře hlídá i databáze (`VarChar(500)`) u `ParticipantRating` i `Rating`, hvězdičky 1–5 `CHECK` u obou (review #313). Komentář vidí hodnocený účastník. Po smazání superadminem jde hodnocení jen vrátit, ne dát znovu. Model a výpočet průměrů ve sprintu 3 (#180), dávání hodnocení ve sprintu 4 (#66, PO 10. 11.).
- Hodnotit smí jen ten, kdo byl na akci `approved`, a až po skončení akce. Potvrzená docházka podmínkou není. Akce, která nedosáhla minima (nekonala se – počet schválených pod `minParticipants`), hodnotit nejde, ani přes API: `EVENT_NOT_HELD` (review #314), stejně jako detail akce říká „Akce se nekonala“ a tlačítko „Ohodnotit akci“ se nenabízí. Hodnotit jde do 14 dnů od konce akce a do té doby jde hodnocení změnit (tým 4. 11.): 14 kalendářních dní v pražském čase, ne 14 × 24 h – celý 14. den po dni konce akce (review #313). Platí pro `Rating` i `ParticipantRating`: kód odmítnutí `RATING_WINDOW_CLOSED`, lhůta v `modules/rating/domain/rating-window.ts` (#66).
- Hodnocení organizátora se počítá k osobě, u akce skupiny ke skupině. Průměr jako organizátor (`organizerRatingSummary`, z `Rating.organizerStars`, bez akcí skupin) a jako účastník (`participantRatingSummary`, z `ParticipantRating.stars`) jsou čisté funkce v `modules/rating/domain/rating-summary.ts` (#180) pro profil (B-013, #178, #179): zaokrouhlené na jedno desetinné místo, vždy s počtem, bez hodnocení `null`, smazaná hodnocení se nepočítají a nepočítají se ani hodnocení akcí, které admin skryl nebo smazal. Průměr skupiny z `Rating.organizerStars` akcí skupiny: pro stránku skupiny a „Pořádá“ v detailu akce (#98) ho počítá databáze (`GroupRepository.findRating`), pro sekci „Od dobře hodnocených“ (#182) `groupRatingSummary`; která hodnocení se počítají, určuje obojímu `buildOrganizerRatingsWhere`. Počítají se do něj i akce jen pro členy; vidí ho každý (PO 30. 12.). Proběhlé akce na stránce skupiny mají průměr hodnocení akce s počtem. „Dobře hodnocený“ = průměr aspoň 4,5 z nejméně 3 hodnocení.
- Rychlé hodnocení účastníků (PO 4. 11., Figma D-05): organizátor nejdřív „Všem stejně“ – hvězdičky (předvyplněno 5★) a jeden komentář pro všechny, pak jednotlivým účastníkům dá individuální hodnocení (hvězdičky i komentář). Odškrtnout, kdo nepřišel, půjde až v dalších sprintech. Uloží se hodnocení každého účastníka zvlášť, výchozí hodnota pro akci se neukládá. Jeden zápis v transakci; `decideParticipantRating` platí pro každého.
- Organizátor vidí hodnocení a komentáře svých akcí (ve správě akce): `GET /api/events/:id/ratings` – průměry s počtem a jednotlivá hodnocení s autorem a komentářem; vidí ho organizátor a u akce skupiny i aktivní správci skupiny, jako správu akce ([#322](https://github.com/applifting-vsecourse/team-3/pull/322)).
- Hodnocení účastníka i s komentářem je vidět na jeho veřejném profilu (B-013).
- FE: stránka `/akce/:id/hodnoceni` pro účastníka (C-03, sem vede e-mail „Ohodnoť akci“); organizátor má D-05 na `/akce/:id/hodnoceni-ucastniku`, kam vede správa akce i e-mail „Ohodnoť účastníky“ a kam ho první adresa přesměruje (Figma, stránka „Moje akce a správa akce“).

**Hotovo, když:**

- [x] Testy výpočtu průměru a oprávnění k hodnocení účastníka (#180).
- [x] Testy oprávnění k hodnocení akce a organizátora a API (#66).
- [x] Test lhůty 14 dnů pro `Rating` i `ParticipantRating`: den 14 projde, později `RATING_WINDOW_CLOSED`; změna hodnocení po lhůtě taky ne (#66). Kalendářní dny v pražském čase i přes změnu času (review #313); konec akce přesně o pražské půlnoci patří ke dni před ní (review #314).
- [x] Test: správce skupiny, který akci nezaložil, účastníky akce skupiny nehodnotí (`NOT_ORGANIZER`).

---

### B-061 Nahlášení

`US-10` · FS · S · závisí na: B-060, B-052

> Sprint 5 (#67).

- Model `Report`: `targetType` (`user` / `event` / `group` / `rating` / `participant_rating`), `targetId`, `reason` (`spam` / `fraud` / `inappropriate` / `dangerous` / `other`; `dangerous` přidalo #542), `comment?` (max. 500 znaků), `reporterId`, `status` (`open` / `rejected` / `resolved`).
- `POST /api/reports` jen přihlášený. Nahlášení samo nic neskryje. Nahlášený se nedozví, kdo ho nahlásil (`reporterId` nikdy nejde ven mimo admin API).
- FE: „Nahlásit“ (menu ⋯) u akce, profilu, skupiny a hodnocení, dialog s důvodem.
  > Místo menu ⋯ tichý odkaz „Nahlásit akci / uživatele / skupinu“ na konci stránky a „Nahlásit“ jako poslední řádek každého hodnocení (pod hvězdičkami, komentářem a akcí), všude stejný dialog (#542, Figma A-05r a A-06a, stav 2. 12.; skupina a hodnocení #67).
- Hodnocení účastníka má vlastní typ `participant_rating` (PO 4. 11.): je s komentářem na veřejném profilu a `targetId` bez cizího klíče by z `rating` nepoznal tabulku. Hotové nejpozději s komentáři na profilu.

---

### B-062 Administrace – přístup a fronta nahlášení

`US-19` · FS · M · závisí na: B-061

> Sprint 5 (#71, #353).

- `AdminGuard` (role `admin`) na všech `/api/admin/*`.
- `GET /api/admin/reports` – seskupené podle cíle: typ, důvody, komentáře, počet nahlášení, odkaz na obsah.
- FE `/admin` (v hlavičce jen pro admina): fronta nahlášení, filtry otevřené / vyřízené.

**Hotovo, když:**

- [x] Test: běžný uživatel na admin API dostane 403 (#308).

---

### B-063 Zásahy superadmina a jejich historie

`US-19` · FS · M · závisí na: B-062

> Sprint 4 (PO 10. 11., P2): první nástřel bez fronty nahlášení (B-062 mimo scope). Z B-062 se vezme jen `AdminGuard`; admin upraví nebo deaktivuje jakoukoli akci přímo z jejího detailu. Deaktivace není zrušení: akci skryje (`status = hidden`, zmizí z výpisu, mapy i úvodní stránky, detail řekne, že akce není dostupná – API 404, B-026 a jde vrátit, zrušení (B-028) posílá e-mail účastníkům a vrátit nejde. Deaktivace se zapíše do historie (`ModerationAction`, `hide_event`); pro úpravu akce superadminem typ zásahu zatím chybí. Blokace uživatelů je volitelný bonus; zbytek B-063 až s B-062.
>
> Sprint 5: sekce Správa v menu a blokace uživatele (#440), vyřízení nahlášení (#71).

- Nahlášení zamítnout, nebo schválit se zásahem a povinným důvodem:
  - **zablokovat uživatele** → nepřihlásí se, jeho nadcházející akce se zruší s e-mailem přihlášeným, nebo na volbu superadmina jen deaktivují a s odblokováním se vrátí (#71, Figma S-02b); zablokovaný dostane důvod e-mailem
  - **skrýt / smazat akci** → organizátor dostane e-mail s důvodem
  - **smazat hodnocení**
  - **deaktivovat skupinu** (rozhodnutí týmu 7. 12., #71) → zmizí ze seznamů, stránka 404 kromě superadmina, nadcházející akce se deaktivují s ní a s vrácením se vrátí; správci dostanou e-mail s důvodem
- Každý zásah jde vrátit. Záložka Statistiky (#353, Figma S-03) počítá zásahy za 30 dní, vrácené a jak rychle se nahlášení vyřizují. Model `ModerationAction` (kdo, co, kdy, důvod, vráceno) a historie v administraci.

**Hotovo, když:**

- [x] Testy: blokace zruší nadcházející akce; vrácení obnoví stav (#71).

---

# Fáze 7 – Monetizace

> Planning sprintu 5 (25. 11.): monetizace podle #354 místo původního předplatného organizátora a platby potvrzované adminem. Evidence docházky je odložená. Velikost a závislosti nových úkolů doplní tým.

### B-070 Tarify a simulovaná platba kartou

`US-14` · FS · závisí na: – · #354

- [návrh] Stránka tarifů s výčtem, co který tarif odemyká.
- Platba je simulovaná: formulář na číslo karty, platnost a CVC (nic se neukládá) a animace, že platba proběhla; pak se funkce odemkne.
- Odemčení hlídá backend, testy.
- [návrh] Volba měsíčního nebo ročního tarifu; do kdy platí, je vidět v Můj profil. Po „zaplacení“ přijde potvrzovací e-mail. K tarifům se dostanu ze zamčené funkce a z úvodní stránky.

**Mimo rozsah:** skutečná platební brána.

---

### B-071 Paywall placených funkcí

`US-14` · FS · závisí na: B-070 · #354

- Za paywall navrhujeme (planning sprintu 5): zakládání privátních akcí ve skupinách (= „jen pro členy“, #70), hledání parťáka (B-092), propagaci akce (B-074) a topování akce (B-073).
- Zamčená funkce ukáže, který tarif ji odemkne, s odkazem na tarify.
- Paywall platí jen pro nově založené: akce jen pro členy, které skupiny založily dřív, zůstanou.
- Zdarma na začátek (#797, potvrzeno 31. 12. 2026): každý účet včetně dříve založených má jednou 3 topování, 1 promování a 3 akce skupiny jen pro členy. Nepropadají a nedoplňují se. Akce jen pro členy se počítá tomu, kdo ji založil bez Plus, i když ji zruší nebo skupinu předá; kopie je nová akce.
- Tarif Plus obsahuje 3 topování měsíčně, nevyužitá se nepřevádějí; další topování jde dokoupit i bez Plus, stejnou simulovanou platbou (PO 29. 11.).
- Kdo přijde na platbu z topování akce (B-073), vrátí se po „zaplacení“ na detail té akce s otevřeným dialogem a topování dokončí (PO 29. 11.).

---

### B-072 Evidence docházky (odloženo)

Ve sprintu 5 se nedělá a zatím ani není placená funkce (#68, #82).

---

### B-073 Topování akce

`US-15` · FS · M · závisí na: B-071, B-025 · #69

- Topování (vyšší pozice v seznamu) je za paywallem (B-071): z 3 topování měsíčně v Plus, ze 3 zdarma na začátek (#797), nebo dokoupené (PO 29. 11.). V tomto pořadí se i berou.
- „Topovat akci“ je v detailu akce, jen pro organizátora. Otevře dialog nad detailem: s topováním k dispozici „Použít 1 ze 3 topování? Akce bude nahoře do …“ Potvrdit / Zrušit; bez něj nabídne Plus nebo dokoupení jednoho topování a po „zaplacení“ se na dialog vrátí (PO 29. 11.).
- Topování platí 3 dny, nejdéle do začátku akce (PO 29. 11. „omezený čas“, 3 dny návrh týmu v #69). Topovat jde jen veřejnou akci.
- Topovaná akce: nahoře ve výpisu (v rámci filtrů), odlišená na mapě, štítek „Topováno“ v tlumeném stylu (ne jako reklama, ne `primary`). Topovaná akce je vždy označená, placené zvýhodnění neskrýváme (#354).
- Topování končí začátkem nebo zrušením akce; při zrušení se běžící topování vrátí (návrh týmu v #69). Topování z tarifu vrácené až v dalším měsíci Plus se připíše k měsíci, kdy se vrátilo, tedy jsou v něm 4. Měsíc Plus běží ode dne nákupu, ne od 1. dne (rozhodnuto 31. 12. 2026, #791).
- S vypnutým `PREMIUM_ENABLED` se topování neuplatní: žádná akce není „Topováno“ ani se nepředřazuje; `promotedUntil` v databázi zůstane a po zapnutí znovu platí, dokud neuplyne.
- E-mail organizátorovi 48 a 24 h před akcí, kolik lidí chybí do minima, nabízí Sdílet / Topovat / Zrušit (#405); „Topovat akci“ vede na detail akce s otevřeným dialogem (PO 29. 11.).

**Hotovo, když:**

- [ ] Test řazení: topovaná akce je první, po začátku/zrušení se neprojevuje.

---

### B-074 Propagace akce

`US-15` · FS · závisí na: B-071 · #104

- Propagace akce = zobrazení relevantním uživatelům (PO 16. 11.), za paywallem (B-071). Jiná služba než topování ve výpisu (F-78). Hlavně pro akci, které chybí lidé (US-15).
- Návrh kritérií v #104 (potvrdí PO na Sprint Review): v detailu akce ve stejném dialogu jako topování (záložka „Propagovat“, u akce pod minimem otevřená jako první); 1 propagace měsíčně v Plus, 1 zdarma na začátek (#797), jinak 99 Kč stejnou simulovanou platbou.
- 3 dny (nejdéle do začátku) se akce ukazuje se štítkem „Propagováno“ v „Podle tvých zájmů“ a „Kousek od tebe“ lidem, kteří mají její aktivitu v zájmech a domov do 25 km; ne organizátorovi, ne těm, kdo už na akci jsou. Ti při spuštění dostanou jedno upozornění (nejvýš 200 nejbližších) a e-mail jen s vypínačem „Propagované akce v okolí“ (výchozí vypnutý, zapíná si ho každý sám), nejvýš jeden za 7 dní. Posílá plánovač, ne požadavek.
- Zrušení akce propagaci ukončí. Vrátí ji, jen když o ní ještě nikdo nedostal upozornění (rozhodnuto 31. 12. 2026, #791). S vypnutým `PREMIUM_ENABLED` není nic vidět. Export a smazání účtu propagace zahrnují.

---

# Fáze 8 – Dokončení

### B-080 Export dat a smazání účtu

`US-05` · FS · M · závisí na: B-060, B-055

> Odloženo (tým 25. 11.): ve sprintu 5 se nedělá.

- `GET /api/me/export` – JSON s profilem, účastmi, pořádanými akcemi, členstvími a hodnoceními.
- `DELETE /api/me` (s potvrzením heslem): nadcházející pořádané akce se zruší, jméno u proběhlých akcí a hodnocení se anonymizuje („Smazaný uživatel“), přihlášení se znemožní. Poslední správce skupiny musí předat správu, jinak se skupina deaktivuje.

**Hotovo, když:**

- [ ] Testy anonymizace a zrušení akcí.

---

### B-081 Právní stránky a souhlasy

`F-65` · FE · S · závisí na: B-010

- Stránky `/podminky`, `/ochrana-udaju`, cookies lišta (jen technicky nutné cookies → informační lišta bez souhlasu s ostatními). Text dodá tým / PO (otevřená otázka), zatím placeholder s jasnou značkou.

---

### B-082 Ukázková data pro demo

`F-64` · BE · M · závisí na: B-073, B-063 · sprint 5: #460

- Navazuje na testovací data ze sprintu 2 (#47: akce, skupiny a účasti v Praze podle kategorií B-002, termíny relativní k okamžiku seedu). Doplní:
- Seed „demo“ režim: cca 30 uživatelů, 8 skupin (Praha + 2 menší města), 60 akcí v příštích 4 týdnech v různých stavech (plno, chybí lidé, se schvalováním, zrušená, topovaná), proběhlé akce s hodnoceními a otevřená nahlášení. Data pro sprint 5 upřesní #460.
- Demo účty (návštěvník-uživatel, organizátor, správce skupiny, admin) do README.

---

### B-083 Smoke test klíčových scénářů

`F-61` · FS · M · závisí na: B-073 · sprint 6 (#50)

- Integrační testy API (supertest nad testovací DB) pro: registrace → ověření → založení akce → přihláška → schválení → plná kapacita → zrušení; simulovaná platba → odemčení placené funkce (B-070).
- Přidat do CI.

---

### B-084 Monitoring, logy a zálohy

`F-62, F-63` · BE · S · závisí na: –

- Strukturované logy (pino nebo Nest logger v JSON), request ID, bez osobních údajů a bez IP adres.
- Healthcheck `GET /api/health` (DB dostupná).
- Skript pro zálohu a obnovu DB (`pg_dump` / `pg_restore`) a postup v README.

---

### B-085 Odstranění vzorové quack feature

– · FS · S · závisí na: B-024

- Až budou mít akce vlastní BE i FE (vzor je převzatý), odstraň `Quack` model, modul, seed, FE feature a route.

**Hotovo, když:**

- [ ] `pnpm check-all` projde a v kódu není `quack` (kromě jména lokální databáze `quacker` v `docker-compose.yml` a `.env.example`: přejmenování by rozbilo už vytvořené lokální databáze; hotovo v #38).

---

# Fáze 9 – Objevování a lidé

Planning sprintu 5 (25. 11.). Zadání a akceptační kritéria jsou v issues; tady je jen shrnutí. Velikost a závislosti doplní tým.

### B-090 Oblíbené akce

`US-23` · FS · #80

- Na kartě a detailu akce jde akci přidat do oblíbených a odebrat (jen přihlášený). Není to přihláška.
- Oblíbené akce najdu v Moje (nadcházející; proběhlé a zrušené jsou odlišené).
- [návrh] O změně nebo zrušení oblíbené akce dostanu upozornění (#86).

### B-091 Podobné akce na detailu akce

`US-24` · FS · #351

- Detail akce má sekci „Podobné akce“: nadcházející akce stejné aktivity, [návrh] doplněné akcemi ze stejné kategorie, seřazené podle vzdálenosti od místa akce; [návrh] nejvýš 4.
- Bez aktuální akce, zrušených a proběhlých akcí; akce jen pro členy jen členům skupiny. Když žádná podobná akce není, sekce se neukáže.

### B-092 Najdi parťáka (swipe)

`US-25` · FS · #84, #347

- Lidé v dosahu s podobnými aktivitami, procházení swipem ve stylu Tinderu (planning sprintu 5). Pokrývá i návrhy přátel (#347).
- [návrh] Při výběru počítat i se společně navštívenými akcemi.
- Za paywallem (B-071).

### B-093 Přezdívka a celé jméno

`US-26` · FS · #346

- Jméno, příjmení a přezdívka. Přezdívku vidí všichni; celé jméno jen organizátor akce, na kterou se uživatel přihlásil, správce skupiny, ve které je, a přátelé.
- `User.firstName`, `lastName`, `nickname` (2–30 znaků, nemusí být unikátní); `name` = jméno a příjmení. Migrace: první slovo jména je jméno, přezdívka „jméno a iniciála příjmení“. Registrace e-mailem vyžaduje všechna tři pole, Google předvyplní přezdívku křestním jménem, průvodce /vitej nabízí přezdívku.
- Rozhoduje backend, modul `person` (`PersonNameService.closeTo`): osoba v API je `{ id, nickname, fullName }`, `fullName` jen blízkým – člověk sám, přátelé, kdo spravuje akci, na kterou se kdy přihlásil (přihláška v jakémkoli stavu, i odhlášená, a i po akci), aktivní správce skupiny, kde je členem nebo o členství žádá (rozhodnutí týmu 2. 12.). E-maily a upozornění podle příjemce, Najdi parťáka a pozvánka jen přezdívka, superadmin v administraci celé jméno.

### B-094 Pozvánka do aplikace od kamaráda

`US-27` · FS · #406, #554

- [návrh] Vlastní odkaz s pozvánkou vede na profil zvoucího s rozmazaným „Kam jde“; při registraci „{jméno} tě zve na HobbyHub“ a v onboardingu může pozvaný poslat zvoucímu žádost o přátelství, kterou zvoucí přijme nebo odmítne (PO 29. 11.). Kritéria jsou v #406 a #554.

### B-095 Pozvánka do skupiny odkazem

`US-28` · FS · #352, #742

- Odkaz s pozvánkou do skupiny; kdo přijde přes pozvánku od správce, nemusí čekat na schválení.
- Každá pozvánka je jednorázová (PO 6.–7. 12., #742): platí 7 dní a spotřebuje ji první, kdo se přes ni přidá. Správce nic nenastavuje, pozvánky se nevypisují ani neruší. Pozvánka e-mailem je stejný odkaz poslaný z aplikace: adresa se neukládá a projde s jakýmkoli účtem. Správa u člena ukáže, přes jakou pozvánku přišel.
- API: `POST /api/groups/:id/invite-links` (bez těla; jen aktivní správce aktivní skupiny; kód 16 bajtů z CSPRNG; nejvýš 50 nepoužitých odkazů `409 GROUP_INVITE_LINK_LIMIT`), `POST /api/groups/:id/email-invites` (`{ email }`; 20 za 24 h na skupinu a 30 na odesílatele `429 GROUP_INVITE_EMAIL_LIMIT`; člen nebo zablokovaný na té adrese `409`), `GET /api/group-invites/:code` (veřejné, limit 60 dotazů / 10 min na IP), `GET /api/group-invites/:code/preview` (náhled pro WhatsApp aj.), `POST /api/group-invites/:code/accept` (ověřený e-mail; rovnou `active`, čekající žádost se schválí, pozvánka se spotřebuje v transakci s členstvím; zablokovaný `403 MEMBER_BLOCKED`). Neznámý, použitý i prošlý kód, pozvánka bývalého správce a deaktivovaná skupina = `404 GROUP_INVITE_NOT_FOUND`; u skutečného kódu aktivní skupiny s `groupId`. Prošlé pozvánky se smažou při vytvoření další. Správci dostanou upozornění v centru (`group-invite-joined`).
- FE: `/pozvanka-do-skupiny/:kód` – přihlášený se rovnou přidá, návštěvník přijde na stránku skupiny s `?pozvanka=` a „Přidat se do skupiny“ ho vede přes přihlášení zpět; použitá nebo prošlá pozvánka ukáže „Pozvánka už neplatí“ s „Na stránku skupiny“. Ve správě rozbalovací „Pozvat do skupiny“ místo „Sdílet pozvánku“ se třemi možnostmi „Sdílet stránku skupiny“, „Odkaz bez schvalování“ (modal s vysvětlením, „Vytvořit odkaz“ a pak odkaz ke zkopírování s „Vytvořit další“) a „Pozvánka e-mailem“ (modal s adresou a „Poslat“) (Figma D-07h, D-07hd, D-07h1, D-07hd1, D-07ld, D-07kd, D-07id, A-08g, A-08gd). Pozvánky platí i když skupina nenabírá (#618, tým 5. 12.).

### B-096 Skupiny podle místa

`US-16` · FS · #81

- U skupin filtry a rychlé filtry jako u akcí (nabíráme / volné místo) a orientace podle místa, případně s mapou (PO 16. 11.). [návrh] Na mapě a ve filtru okolí je skupina podle své lokality (obce) a je vidět, kde se konají její nadcházející akce. Návrh ve Figmě (#458).

---

## Otevřené otázky a výchozí volby

Dokud tým nebo PO nerozhodne jinak, agent použije výchozí volbu.

| #   | Otázka                                                                            | Výchozí volba                                                                                                                                                                                                                                                           | Kdo rozhodne |
| --- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Q1  | Mapa a našeptávač míst (poznámky zmiňují Google Maps)                             | Leaflet + OSM, místo klikem do mapy + textová adresa, lokality z vlastního číselníku                                                                                                                                                                                    | Tým          |
| Q2  | Služba pro odhad lokality z IP                                                    | Offline tabulka z DB-IP Lite (CC BY 4.0) v repu, při chybě a u příliš širokých rozsahů celé Česko (tým 28. 10., #55, #299)                                                                                                                                              | Tým          |
| Q3  | Nahrávání fotek (profil, skupina, akce)                                           | Akce a skupina: organizátor nebo správce nahraje obrázek jako soubor, bez něj obrázek aktivity (PO 10. 11., #77; skupina 18. 11.). Profil zatím jen URL obrázku                                                                                                         | PO           |
| Q4  | Podle čeho vybírat akce na úvodní stránce (F-68)                                  | Nejbližší termín v lokalitě, topované první; sekce podle #182, pravidla v docs/ux-audit.md                                                                                                                                                                              | PO           |
| Q5  | Text obchodních podmínek a zásad ochrany údajů (F-65)                             | Placeholder                                                                                                                                                                                                                                                             | PO           |
| Q6  | Ukázková data – dodá PO reálné skupiny ze sondy? (F-64)                           | Tým vymyslí realistická data                                                                                                                                                                                                                                            | PO           |
| Q7  | Zálohy – jak dlouho držet a kdo odpovídá po předání (F-63)                        | 7 denních záloh                                                                                                                                                                                                                                                         | PO           |
| Q8  | Brand – logo, barvy, referenční aplikace (F-67)                                   | Podle design systému z nástřelu designu                                                                                                                                                                                                                                 | PO / tým     |
| Q9  | Filtr Obsazenost: Volná místa / Chybí lidé (návrh týmu 20. 10., rozšířen 23. 10.) | PO 10. 11.: v této podobě hledajícímu nedává smysl. Tým 14. 11. (#305): přepínač „Jen s volným místem“, výchozí vypnutý; „Chybí lidé“ jen v rychlém výběru „Tady chybíš“ a v sekci „Tady chybíš“ na úvodní stránce. PO viděl na Sprint Review 4, uzavřeno.              | Rozhodnuto   |
| Q10 | Výchozí pohled /akce na mobilu                                                    | Mapa přes celou obrazovku, seznam ve vysouvacím panelu                                                                                                                                                                                                                  | PO           |
| Q11 | Zrušení, nebo smazání akce                                                        | Jen zrušení se štítkem „Zrušeno“, akce se nemaže; zrušení nejde vrátit (PO 10. 11.)                                                                                                                                                                                     | PO           |
| Q12 | Organizátor jako účastník vlastní akce                                            | Není automaticky, může se přihlásit; jeho přihláška se neschvaluje a počítá se do kapacity                                                                                                                                                                              | PO           |
| Q13 | Seznam kategorií a aktivit (B-002)                                                | Seznam týmu z 20. 10. (8 kategorií + „Jiné“), konzultace s PO na standupu 23. 10.                                                                                                                                                                                       | Tým          |
| Q14 | Co znamená lokalita a co adresa akce (PO 26. 11.: lokalitu brát z adresy)         | PO 26. 11.: adresa se zadává jednou a lokalita se z ní (a ze špendlíku) doplní sama; formulář ukazuje lokalitu jen jako řádek „Lokalita pro vyhledávání: X · Změnit“, ruční výběr jen když ji nejde určit nebo po „Změnit“ / „Vybrat ručně“ (#303, PR #417). Rozhodnuto | PO           |

## Mimo MVP (agent nedělá)

Chat a soukromé zprávy, QR docházka, evidence docházky (B-072, odložená), poloha zařízení (GPS), náhradníci, opakované akce, doporučení podle navštívených akcí (#72), kalendářní pohled, akce z vnějších zdrojů, reklamy, prémium pro uživatele.

Upozornění v aplikaci (centrum upozornění B-044, #86) a přátelé (B-017) se do scope dostaly na planningu sprintu 4 (PO 10. 11., `docs/zapis-planning-sprint4.md`). Oblíbené a podobné akce, Najdi parťáka (swipe), skupiny na mapě, tarify s paywallem, topování a propagace akce na planningu sprintu 5 (25. 11., `docs/zapis-planning-sprint5.md`, Fáze 7 a 9). Přidání do kalendáře (.ics a Google Kalendář) se do scope dostalo z produktového auditu 29. 11. (PO-05 v #515, issue #520); jako nová funkce ho PO schvaluje dodatečně, jak se tým domluvil.
