# HobbyHub – scope sprintu 6

**Zapsáno:** 8. 12. 2026, priority upravené 16. 12. 2026 · **Sprint 6:** od 8. 12. 2026, poslední sprint

## Scope sprintu 6

Body jsou seřazené podle priority.

1. **Dodělat a vymazlit, co máme.** Dodělat nedodělané features, opravit bugy a nepřesnosti a aplikaci vylepšit. Issues přesunuté ze sprintu 5 jsou na boardu v iteraci Sprint 6.
2. **Monetizace.** Ucelit ji a zamyslet se, kde by ještě dávala smysl. Průběžně ji schvalujeme s PO. Směr a feature „Jak se akce plní“ níže PO schválil 10. 12. 2026 v Teams.
3. **Doladění aplikace: code review.** Na stejné úrovni jako monetizace.
   - **Naše vlastní code review:**
     - bezpečnost kódu (#172, #593, #594)
     - zranitelné knihovny a aktualizace knihoven (#172, #396)
     - shrnutí PR
     - smoke test (#50, #467)
     - monitoring, logy a zálohy (#51), přesunuté ze sprintu 5
   - **Zapracovat code review #2 od kolegů** (14. a 15. 12. 2026): bezpečnost, škálovatelnost a principy. Frontend a struktura projektu #762, backend #763; co změníme, co ne a proč, je v #764 a #765.
4. **Další features: každý si vybere jednu, kterou si chce vyzkoušet.** Vybírá z nápadů níže. Není to striktní: když je nestihneme, nevadí to, a kdo bude chtít zkusit něco jiného, může si feature změnit. Předběžně:
   - Verča: termín pro zrušení účasti a náhradníci
   - Eliška: Jak se akce plní
   - Adela: hlasování o termínu ve skupině
   - Martin: měsíc v kostce

## Nápady na features

**Směr [PO 10. 12. 2026, Teams]:** dál nevětvíme do šířky. Přidáváme jen to, co společně uzavírá životní cyklus akce a dává organizátorovi i účastníkovi důvod si Plus zaplatit. Nápady jsou seřazené podle fáze akce.

| Fáze         | Nápad                                                                | Co to je                                                                                                                                                                                                         | Souvisí                                                  |
| ------------ | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Před akcí    | Hlasování o termínu                                                  | U skupin: správce nabídne víc termínů, členové hlasují                                                                                                                                                           | –                                                        |
| Před akcí    | Komunikace ve skupinách                                              | Víc komunikace ve skupině (diskuze, chat)                                                                                                                                                                        | –                                                        |
| Před akcí    | Poptávka po aktivitě                                                 | Návrh z hackathonu: chci akci, ale nejsem organizátor, a organizátor ji podle zájmu založí                                                                                                                       | #83                                                      |
| Před akcí    | Sledování organizátora nebo skupiny [PO: možné, spíš když zbude čas] | Upozornění, když organizátor nebo skupina zveřejní novou akci. Do směru zapadá tím, že se o další akci dozví lidé, kteří organizátora už znají: akce rychleji dosáhne minima a parta zůstane pohromadě i po akci | #359, #362                                               |
| Přihlašování | Termín pro zrušení účasti a náhradníci                               | U placené akce (třeba pronájem hřiště) termín, po kterém už nejde zrušit účast; uvolněné místo pak přebírají náhradníci. Čekací listinu s upozorněním na uvolněné místo už máme (#547), znovu se nestaví         | #79, #547                                                |
| Po akci      | Docházka                                                             | Kdo na akci opravdu přišel, jako další statistika                                                                                                                                                                | #68, #82, #325                                           |
| Po akci      | Zpětná vazba pro organizátora                                        | Formálnější zpětná vazba e-mailem nebo odkazem na vlastní formulář; vlastní šablona formuláře může být v Plus                                                                                                    | –                                                        |
| Přehledy     | **Jak se akce plní** (favorit)                                       | Statistiky naplnění akcí pro organizátora i superadmina, popis níže                                                                                                                                              | Správa › Statistiky (#353, Figma S-03), promování (#104) |
| Přehledy     | Mapa, odkud účastníci jsou                                           | Pro organizátory a skupiny, souhrnná metrika pro dosah a cílení; jen po lokalitách, bez jednotlivců                                                                                                              | –                                                        |
| Přehledy     | Měsíc v kostce                                                       | Pro účastníky, ve stylu Spotify Wrapped                                                                                                                                                                          | –                                                        |

## Byznysový pohled

HobbyHub dnes přináší hodnotu hledajícím (najdu partu na svůj koníček) a organizátorům (doplním lidi do minima, aby se akce konala). Do budoucna i klubům a obcím, teoreticky s napojením na Munipolis.

Příjem plyne z tarifu Plus, topování a promování akcí ([tarify-a-topovani.md](tarify-a-topovani.md)). Větší peníze by byly u klubů a oddílů. Ti by ale platili za to, že se jejich akce opravdu konají a aplikace jim přináší hodnotu, a to dnes neumíme ukázat: nikde nevidíme, kolik akcí skutečně dosáhne minima, a organizátor nevidí, co mu přineslo zaplacené promování.

## Feature „Jak se akce plní“ [PO 10. 12. 2026, Teams] schváleno

Statistiky, jak se akce plní: kolik procent proběhlých akcí dosáhlo minima, za jak dlouho a kolik jich bylo zrušeno kvůli lidem.

- **Organizátor** vidí, jak se plní jeho akce, hlavně když jich pořádá víc. U promované akce vidí, kolik lidí se během promování přihlásilo. Má důvod se vracet a ví, že se mu placení vyplatilo.
- **Superadmin** vidí ve Statistikách, jak aplikace funguje, jestli přináší hodnotu a jak moc ji lidé využívají. Jako rozšíření by šla přidat zpětná vazba od účastníků i organizátorů, podle které by se aplikace dál rozvíjela.
- **Závěrečná prezentace:** využití aplikace v číslech pro zákazníka a management.

Aby šlo spočítat i akce zrušené kvůli lidem, přibude při zrušení akce výběr důvodu (Nesešlo se dost lidí / Počasí / Osobní důvody / Jiný). Dnes je důvod jen volný text (`cancelReason`), který se ukazuje na detailu akce a ve správě. Základní statistiky budou zdarma, protože vedou organizátora k placeným funkcím; podrobnější přehled může být výhodou Plus.
