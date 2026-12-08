# HobbyHub – scope sprintu 6

**Zapsáno:** 8. 12. 2026 · **Sprint 6:** od 8. 12. 2026, poslední sprint

## Scope sprintu 6

1. **Produktové zamyšlení: monetizace.** Navrhnout, jak by monetizace dávala smysl, a schválit to s PO. Podklad je byznysový pohled a feature „Jak se akce plní“ níže.
2. **Doladění aplikace: code review.**
   - bezpečnost kódu (#172, #593, #594)
   - zranitelné knihovny a aktualizace knihoven (#172, #396)
   - shrnutí PR
   - smoke test (#50, #467)
3. **Další features: každý navrhne jednu, kterou si chce vyzkoušet.** Nápady jsou v tabulce níže.

## Nápady na features

| Nápad                               | Co to je                                                            | Souvisí                                |
| ----------------------------------- | ------------------------------------------------------------------- | -------------------------------------- |
| **Jak se akce plní** (favorit)      | Statistiky naplnění akcí pro organizátora i superadmina, popis níže | –                                      |
| Náhradníci                          | Náhradníci na akci                                                  | #79, navazuje na čekací listinu (#547) |
| Docházka                            | Kdo na akci opravdu přišel                                          | #68, #82, #325                         |
| Sledování organizátora nebo skupiny | Upozornění, když zveřejní novou akci                                | #359, #362                             |
| Hlasování o termínu akce            | Organizátor nabídne víc termínů, lidé hlasují                       | #83                                    |

## Byznysový pohled

HobbyHub dnes přináší hodnotu hledajícím (najdu partu na svůj koníček) a organizátorům (doplním lidi do minima, aby se akce konala). Do budoucna i klubům a obcím, teoreticky s napojením na Munipolis.

Příjem plyne z tarifu Plus, topování a promování akcí. Větší peníze by byly u klubů a oddílů. Ti by ale platili za to, že se jejich akce opravdu konají a aplikace jim přináší hodnotu, a to dnes neumíme ukázat: nikde nevidíme, kolik akcí skutečně dosáhne minima, a organizátor nevidí, co mu přineslo zaplacené promování.

Dál bychom už nevětvili do šířky. Přidávali bychom jen to, co společně uzavírá životní cyklus akce a dává organizátorovi i účastníkovi důvod si Plus zaplatit:

- **Před akcí:** hlasování o termínu a u skupin víc komunikace (diskuze, chat). Poptávka po aktivitě z návrhu z hackathonu: chci akci, ale nejsem organizátor, a organizátor ji podle zájmu založí (souvisí #83).
- **Přihlašování:** u placené akce (třeba pronájem hřiště) termín, po kterém už nejde zrušit účast. Uvolněné místo pak přebírají náhradníci (#79, čekací listina #547).
- **Po akci:** docházka jako další statistika (#68, #325) a formálnější zpětná vazba pro organizátora e-mailem nebo odkazem na vlastní formulář. Vlastní šablona formuláře může být v Plus.
- **Přehledy:** pro organizátory a skupiny mapa, odkud účastníci jsou, jako souhrnná metrika pro dosah a cílení (jen po lokalitách, bez jednotlivců). Pro účastníky „měsíc v kostce“ ve stylu Spotify Wrapped.

## Feature „Jak se akce plní“ [návrh, čeká na PO]

Statistiky, jak se akce plní: kolik procent proběhlých akcí dosáhlo minima, za jak dlouho a kolik jich bylo zrušeno kvůli lidem.

- **Organizátor** vidí, jak se plní jeho akce, hlavně když jich pořádá víc. U promované akce vidí, kolik lidí se během promování přihlásilo. Má důvod se vracet a ví, že se mu placení vyplatilo.
- **Superadmin** vidí ve Statistikách, jak aplikace funguje, jestli přináší hodnotu a jak moc ji lidé využívají. Jako rozšíření by šla přidat zpětná vazba od účastníků i organizátorů, podle které by se aplikace dál rozvíjela.
- **Závěrečná prezentace:** využití aplikace v číslech pro zákazníka a management.

Aby šlo spočítat i akce zrušené kvůli lidem, přibude při zrušení akce výběr důvodu (Nesešlo se dost lidí / Počasí / Osobní důvody / Jiný). Základní statistiky budou zdarma, protože vedou organizátora k placeným funkcím; podrobnější přehled může být výhodou Plus.
