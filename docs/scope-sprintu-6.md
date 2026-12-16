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
   - Verča: termín pro zrušení účasti a náhradníci (#79)
   - Eliška: Jak se akce plní (#768)
   - Adela: hlasování o termínu ve skupině (#769)
   - Martin: měsíc v kostce (#770)

   Monetizace má svoje issue #771.

## Nápady na features

**Směr [PO 10. 12. 2026, Teams]:** dál nevětvíme do šířky. Přidáváme jen to, co společně uzavírá životní cyklus akce a dává organizátorovi i účastníkovi důvod si Plus zaplatit. Nápady jsou seřazené podle fáze akce.

| Fáze         | Nápad                                                                | Co to je                                                                                                                                                                                                                                              | Souvisí                                                        |
| ------------ | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Před akcí    | Hlasování o termínu                                                  | U skupin: správce nabídne víc termínů, členové hlasují                                                                                                                                                                                                | #769                                                           |
| Před akcí    | Komunikace ve skupinách                                              | Víc komunikace ve skupině (diskuze, chat)                                                                                                                                                                                                             | –                                                              |
| Před akcí    | Poptávka po aktivitě                                                 | Návrh z hackathonu: chci akci, ale nejsem organizátor, a organizátor ji podle zájmu založí                                                                                                                                                            | #83                                                            |
| Před akcí    | Opakovaná akce                                                       | Skupina založí pravidelnou akci (třeba trénink každé úterý) a termíny se vytvoří samy. Podle breakdownu zdarma 2–3 termíny dopředu, víc v prémiu skupiny. Jde dál než „Příště“ (#548) a „Zopakovat akci“ (#534), které vytvoří jen jeden další termín | #76                                                            |
| Před akcí    | Sledování organizátora nebo skupiny [PO: možné, spíš když zbude čas] | Upozornění, když organizátor nebo skupina zveřejní novou akci. Do směru zapadá tím, že se o další akci dozví lidé, kteří organizátora už znají: akce rychleji dosáhne minima a parta zůstane pohromadě i po akci                                      | #359, #362                                                     |
| Přihlašování | Termín pro zrušení účasti a náhradníci                               | U placené akce (třeba pronájem hřiště) termín, po kterém už nejde zrušit účast; uvolněné místo pak přebírají náhradníci. Čekací listinu s upozorněním na uvolněné místo už máme (#547), znovu se nestaví                                              | #79, #547                                                      |
| Po akci      | Docházka                                                             | Kdo na akci opravdu přišel, jako další statistika                                                                                                                                                                                                     | #68, #82, #325                                                 |
| Po akci      | Zpětná vazba pro organizátora                                        | Formálnější zpětná vazba e-mailem nebo odkazem na vlastní formulář; vlastní šablona formuláře může být v Plus                                                                                                                                         | –                                                              |
| Přehledy     | **Jak se akce plní** (favorit)                                       | Statistiky naplnění akcí pro organizátora i superadmina, popis níže                                                                                                                                                                                   | #768, Správa › Statistiky (#353, Figma S-03), promování (#104) |
| Přehledy     | Mapa, odkud účastníci jsou                                           | Pro organizátory a skupiny, souhrnná metrika pro dosah a cílení; jen po lokalitách, bez jednotlivců                                                                                                                                                   | –                                                              |
| Přehledy     | Měsíc v kostce                                                       | Pro účastníky, ve stylu Spotify Wrapped                                                                                                                                                                                                               | #770                                                           |

## Byznysový pohled

HobbyHub dnes přináší hodnotu hledajícím (najdu partu na svůj koníček) a organizátorům (doplním lidi do minima, aby se akce konala). Do budoucna i klubům a obcím, teoreticky s napojením na Munipolis.

Příjem plyne z tarifu Plus, topování a promování akcí ([tarify-a-topovani.md](tarify-a-topovani.md)). Větší peníze by byly u klubů a oddílů. Ti by ale platili za to, že se jejich akce opravdu konají a aplikace jim přináší hodnotu, a to dnes neumíme ukázat: nikde nevidíme, kolik akcí skutečně dosáhne minima, a organizátor nevidí, co mu přineslo zaplacené promování.

## Feature „Jak se akce plní“ [PO 10. 12. 2026, Teams] schváleno

Statistiky, jak se akce plní: kolik procent proběhlých akcí dosáhlo minima, za jak dlouho a kolik jich bylo zrušeno kvůli lidem.

- **Organizátor** vidí, jak se plní jeho akce, hlavně když jich pořádá víc. U promované akce vidí, kolik lidí se během promování přihlásilo. Má důvod se vracet a ví, že se mu placení vyplatilo.
- **Superadmin** vidí ve Statistikách, jak aplikace funguje, jestli přináší hodnotu a jak moc ji lidé využívají. Jako rozšíření by šla přidat zpětná vazba od účastníků i organizátorů, podle které by se aplikace dál rozvíjela.
- **Závěrečná prezentace:** využití aplikace v číslech pro zákazníka a management.

Aby šlo spočítat i akce zrušené kvůli lidem, přibude při zrušení akce výběr důvodu (Nesešlo se dost lidí / Počasí / Osobní důvody / Jiný). Dnes je důvod jen volný text (`cancelReason`), který se ukazuje na detailu akce a ve správě. Základní statistiky budou zdarma, protože vedou organizátora k placeným funkcím; podrobnější přehled může být výhodou Plus.

## Backlog mimo sprint [stav 16. 12. 2026]

Otevřené issues v Product Backlogu, které nejsou v žádném sprintu.

### S prioritou MVP

| Issue                                                                     | Co už je                                                                                                                | Co zbývá                                                                                                                         |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| #62 Další správci a obrázek skupiny                                       | Jmenování dalšího správce, obrázek skupiny (#77), předání správcovství (#509)                                           | Asi nic: ověřit kritérium „poslední správce se role nevzdá“ (#749) a issue zavřít                                                |
| #75 Jeden účet pro účast i pořádání                                       | Funguje tak: organizátor je role, ne zvláštní účet                                                                      | Nic, issue zavřít                                                                                                                |
| #94 Bezpečnost a ochrana osobních údajů                                   | Bezpečnostní audit (#172), smazání účtu a export dat (#64), stránka s podmínkami (`/podminky`)                          | Kritéria nejsou doplněná. Ověřit souhlas se zpracováním údajů a informaci o cookies, pak doplnit kritéria, nebo zavřít           |
| #98 Profil skupiny s historií akcí                                        | Stránka skupiny ukazuje nadcházející i proběhlé akce skupiny                                                            | Hodnocení skupiny: průměr zatím není (B-060)                                                                                     |
| #100 Správci a organizátoři ve skupině                                    | Víc správců se stejnými právy (#62)                                                                                     | Role organizátora: akci skupiny dnes založí jen správce (`NOT_GROUP_ADMIN`)                                                      |
| #365 Kontrola: veřejný profil bez přihlášení a nepoužité hodnoty v modelu | Pole viditelnosti profilu už čte profil (#64), veřejný profil bez přihlášení je záměr (#307) a ukazuje přezdívku (#346) | Hodnota `private` u viditelnosti akce: založit ji pořád nejde, takže je v modelu nepoužitá. Projít model na další nepoužitá pole |

### Ostatní

- **Fotky aktivit (#270):** všechny fotky jsou vygenerované AI (v Claude a ve Figma AI) a README knihovny u každé uvádí původ, takže licenci cizích fotek řešit nepotřebujeme. Issue jde zavřít.
- **Asi už hotové jinde:** upozornění na obdržené hodnocení (#364) řeší #432, obrázek akce ke sdílení (#102) řeší sdílení jako ve Stravě (#511). Obě issues jde zavřít.
- **Nápady na features navíc:** opakovaná akce (#76) a docházka (#68, #82, #325) jsou v tabulce nápadů výše. #325 má na boardu stav Sprint Backlog, ale žádný sprint.
- **Další nápady s prioritou „nice to have“:** doporučení podle navštívených akcí (#72), aktuální poloha zařízení (#73), upozornění na nové akce v okolí (#74), odkaz na externí vstupenky (#78), soukromé zprávy (#85), akce z vnějších zdrojů (#87–#92), prémium bez reklam (#93), Google Kalendář (#96), kalendářní pohled (#97), kurátorované seznamy (#99), zastřešující oddíl (#101), přání opakování akce (#103), reklamní plocha (#105), gamifikace (#106), blokace účastníka organizátorem (#360).
