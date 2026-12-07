# HobbyHub – User stories MVP

Zdroj: Feature breakdown v3.4 po FB1 (9. 10. 2026) zkonzultovaný s PO, Lean Canvas v2 (12. 10. 2026) a upřesnění týmem 9. 10. Features s prioritou **MVP** a skupiny. Příbuzné features jsou sloučené do jedné story. US-20 až US-22 přidal planning sprintu 4 (PO 10. 11. 2026, `docs/zapis-planning-sprint4.md`), US-23 až US-28 planning sprintu 5 (25. 11. 2026, `docs/zapis-planning-sprint5.md`), který změnil i US-14 a US-15.

## Role

| Role                | Kdo to je                                                                                                                 | Label                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| Návštěvník          | Kdokoli nepřihlášený. Akce jen prohlíží.                                                                                  | `role: návštěvník`      |
| Přihlášený uživatel | Hlásí se na akce, přidává se do skupin, hodnotí akce i organizátory, nahlašuje lidi a akce                                | `role: uživatel`        |
| Organizátor akce    | Přihlášený uživatel, který založí akci sám za sebe. Není to zvláštní typ účtu. Tarifem si odemkne placené funkce (US-14). | `role: organizátor`     |
| Správce skupiny     | Kdo skupinu založil, nebo koho správce jmenoval. Všichni správci mají stejná práva (správce = admin skupiny).             | `role: správce skupiny` |
| Superadmin          | Provozovatel / technická podpora: schvaluje nahlášení, blokuje, skrývá akce                                               | `role: superadmin`      |

Každá role umí i všechno, co přihlášený uživatel. Správce skupiny řídí akce skupiny stejně jako organizátor svou akci (US-11 až US-14).

**Labely issue:** `epic: …` podle listu Epicy, `priorita: MVP`, `role: …`.

## Přehled

| ID    | Role                       | Story                                   | Feature                |
| ----- | -------------------------- | --------------------------------------- | ---------------------- |
| US-01 | Návštěvník                 | Úvodní stránka s náhledem akcí          | F-68                   |
| US-02 | Návštěvník                 | Procházení a hledání akcí               | F-01, F-02, F-03, F-04 |
| US-03 | Návštěvník                 | Detail akce a sdílený odkaz             | F-05, F-06             |
| US-04 | Návštěvník                 | Registrace a přihlášení                 | F-10, F-12             |
| US-05 | Uživatel                   | Profil a správa účtu                    | F-11, F-14             |
| US-06 | Uživatel                   | Přihlášení na akci a odhlášení          | F-22, F-19, F-24       |
| US-07 | Uživatel                   | Moje: akce i skupiny                    | F-25                   |
| US-08 | Uživatel                   | E-mailová upozornění                    | F-36, F-37             |
| US-09 | Uživatel                   | Hodnocení akce a organizátora           | F-42, F-41             |
| US-10 | Uživatel                   | Nahlášení uživatele nebo akce           | F-43                   |
| US-11 | Organizátor                | Založení akce s kapacitou               | F-15, F-16, F-19, F-06 |
| US-12 | Organizátor                | Schvalování a správa účastníků          | F-22, F-23, F-38       |
| US-13 | Organizátor                | Úprava a zrušení akce                   | F-17                   |
| US-14 | Uživatel / Organizátor     | Tarify a placené funkce                 | F-55, #354             |
| US-15 | Organizátor                | Topování a propagace akce               | F-54, F-78             |
| US-16 | Správce skupiny            | Založení skupiny a jmenování správců    | F-28                   |
| US-17 | Uživatel / Správce skupiny | Členství ve veřejné a neveřejné skupině | F-30, F-31             |
| US-18 | Správce skupiny            | Akce skupiny                            | F-28, F-15             |
| US-19 | Superadmin                 | Vyřízení nahlášení a zásah              | F-43, F-44             |
| US-20 | Uživatel                   | Onboarding po registraci                | PO 10. 11.             |
| US-21 | Uživatel                   | Centrum upozornění v aplikaci           | PO 10. 11.             |
| US-22 | Uživatel                   | Přátelé                                 | PO 10. 11.             |
| US-23 | Uživatel                   | Oblíbené akce                           | F-27, #80              |
| US-24 | Uživatel                   | Podobné akce                            | #351                   |
| US-25 | Uživatel                   | Najdi parťáka                           | F-35, #84              |
| US-26 | Uživatel                   | Přezdívka a celé jméno                  | #346                   |
| US-27 | Uživatel                   | Pozvánka do aplikace od kamaráda        | #406, #554             |
| US-28 | Správce skupiny            | Pozvánka do skupiny odkazem             | #352                   |

---

# Návštěvník

### US-01 Úvodní stránka s náhledem akcí

`epic: objevování` `priorita: MVP` `role: návštěvník` · F-68

**Jako** návštěvník, který přišel poprvé, **chci** hned pochopit, k čemu HobbyHub je, a vidět akce ve svém okolí, **abych** se rozhodl, jestli pokračovat.

- [ ] Stránka jednou větou vysvětlí, co HobbyHub dělá.
- [ ] Ukazuje náhled nadcházejících akcí podle lokality z IP; když ji nejde zjistit, ukáže Prahu. Lokalita z IP se neukládá.
- [ ] Lokalitu jde ručně změnit bez registrace.
- [ ] Z náhledu se dostanu na detail akce i na celý přehled.

---

### US-02 Procházení a hledání akcí

`epic: objevování` `priorita: MVP` `role: návštěvník` · F-01, F-02, F-03, F-04

**Jako** návštěvník **chci** bez registrace procházet a filtrovat nadcházející akce v seznamu i na mapě, **abych** našel, co mi sedí časem i místem.

- [ ] Seznam i mapa jsou přístupné bez účtu. Na desktopu jsou vedle sebe, na mobilu je mapa přes celou obrazovku a seznam ve vysouvacím panelu (návrh týmu, potvrdit s PO).
- [ ] Položka ukazuje aktivitu, název, termín, místo a kolik lidí chybí; seznam jde řadit podle termínu a vzdálenosti.
- [ ] Na mapě jsou akce jako špendlíky; klepnutí ukáže náhled s proklikem na detail. GPS se nepoužívá.
- [ ] Filtry: lokalita, termín (rozsah od–do s rychlými volbami), typ aktivity (kategorie › aktivita), přepínač „Jen s volným místem“ (výchozí vypnutý, skryje plné akce; tým 14. 11., Q9 v BACKLOG.md); doplňkově hledání podle názvu. Filtry platí pro seznam i mapu.
- [ ] Nezobrazují se proběhlé, zrušené, soukromé akce a akce skupin „jen pro členy“.
- [ ] Vše funguje na mobilu.

---

### US-03 Detail akce a sdílený odkaz

`epic: objevování` `priorita: MVP` `role: návštěvník` · F-05, F-06

**Jako** návštěvník (i ten, komu přišel odkaz do WhatsAppu) **chci** na detailu akce vidět vše potřebné bez registrace, **abych** se rozhodl, jestli se přihlásím.

- [ ] Detail ukazuje název, aktivitu, popis, místo na mapě, termín, cenu, úroveň, organizátora (osobu nebo skupinu), způsob přihlášení, počet přihlášených a kolik chybí.
- [ ] Odkaz na akci se otevře přímo na detailu, bez přihlašovací obrazovky.
- [ ] Jména přihlášených vidí organizátor, schválený účastník a u akce skupiny její členové a správci (#174); ostatní vidí jen obsazenost.
- [ ] Zrušená akce má štítek „Zrušeno“ s důvodem.

---

### US-04 Registrace a přihlášení

`epic: účet` `priorita: MVP` `role: návštěvník` · F-10, F-12

**Jako** návštěvník, který se chce přihlásit na akci, **chci** rychle založit účet nebo se přihlásit a vrátit se na tu samou akci, **abych** ji nemusel hledat znovu.

- [ ] Klepnutí na „Přihlásit se na akci“ nepřihlášeného nabídne přihlášení nebo registraci; po dokončení se vrátím na akci.
- [ ] Registrace e-mailem a heslem (přihlášení přes Google doplnilo #154): jméno, e-mail, silné heslo (validace na frontendu i backendu), potvrzení věku 18+, souhlas s podmínkami a GDPR.
- [ ] Ověřovací odkaz platí 24 h; bez ověřeného e-mailu se nejde hlásit na akce ani je zakládat.
- [ ] Přihlášení e-mailem a heslem; „Zapomenuté heslo“ pošle odkaz s omezenou platností.
- [ ] Jeden účet slouží k účasti i pořádání.

---

# Přihlášený uživatel

### US-05 Profil a správa účtu

`epic: účet` `priorita: MVP` `role: uživatel` · F-11, F-14

**Jako** uživatel **chci** vyplnit profil, rozhodnout, co z něj sdílím, a mít kontrolu nad svým účtem, **aby** mě organizátor poznal a moje údaje byly pod mou kontrolou.

- [ ] Profil: jméno, fotka, bio, zájmy, domovská lokalita (město / městská část); lokalita je výchozí ve filtrech.
- [ ] U fotky, bia a navštívených akcí volím, kdo je vidí: všichni / jen organizátoři mých akcí / nikdo; jméno vidí vždy organizátor akce, na kterou se hlásím.
- [ ] Změna hesla a e-mailu (nový e-mail platí po ověření).
- [ ] Export mých dat a smazání účtu; mé jméno u proběhlých akcí se anonymizuje.

---

### US-06 Přihlášení na akci a odhlášení

`epic: účast` `priorita: MVP` `role: uživatel` · F-22, F-19, F-24

**Jako** uživatel **chci** se přihlásit na akci a v případě potřeby se odhlásit, **abych** si zajistil místo a organizátor věděl, s kým počítat.

- [ ] U akce se schvalováním pošlu žádost s nepovinnou zprávou a vidím „Čeká na schválení“; žádost mohu stáhnout.
- [ ] U akce bez schvalování klepnu na „Přijdu“ a jsem rovnou účastník.
- [ ] Při naplněném maximu je přihlášení zavřené („Plno“).
- [ ] Odhlásit se mohu kdykoli před začátkem akce; místo se uvolní a „chybí X“ se přepočítá.
- [ ] Organizátor není účastníkem své akce automaticky, ale může se na ni přihlásit jako kdokoli jiný (bez schvalování); pak se počítá do obsazenosti. Dvakrát na tutéž akci se přihlásit nejde.

---

### US-07 Moje: akce i skupiny

`epic: účast` `epic: skupiny` `priorita: MVP` `role: uživatel` · F-25

**Jako** uživatel **chci** mít na jednom místě akce, na které jdu, které pořádám, a ty proběhlé, i své skupiny, **abych** měl přehled a mohl je spravovat stejně.

- [ ] Záložky: Přihlášen (schváleno + čeká), Pořádám (vč. akcí mých skupin), Proběhlé.
- [ ] U akce je stav mé účasti a termín; řazeno od nejbližší.
- [ ] Z pořádané akce se dostanu na její správu.
- [ ] Sekce „Moje“ ukazuje i skupiny: které spravuji, kde jsem člen a čekající žádosti (PO 10. 11.).
- [ ] Zakládání, správa a schvalování členů fungují u akcí i skupin stejně – stejné kroky, texty a potvrzení (PO 10. 11.).

---

### US-08 E-mailová upozornění

`epic: komunikace` `priorita: MVP` `role: uživatel` `role: organizátor` · F-36, F-37

**Jako** účastník i organizátor **chci** dostávat e-maily o tom, co se s akcí děje, **abych** nic nepropásl a včas se rozhodl.

- [ ] Účastník: schválení / zamítnutí, změna termínu nebo místa, zrušení s důvodem, připomínka den před akcí.
- [ ] Organizátor: nová žádost o účast, odhlášení účastníka.
- [ ] Organizátor: 48 a 24 h před akcí přehled, kolik lidí chybí do minima, s nabídkou Sdílet / Topovat / Zrušit; při naplněném minimu nepřijde.
- [ ] Každý e-mail má odkaz na akci.

---

### US-09 Hodnocení akce a organizátora

`epic: důvěra` `priorita: MVP` `role: uživatel` · F-42, F-41

**Jako** účastník proběhlé akce **chci** ohodnotit akci a organizátora, **aby** ostatní věděli, komu a čemu věřit.

- [x] Večer po akci přijde e-mail s výzvou k hodnocení (#65): denní dávka ve 21:00 v Praze, později skončené akce další večer; přímý odkaz na hodnocení pro účastníka i organizátora, evidence odeslání a obnova po výpadku.
- [ ] Hodnotit mohu jen akci, na které jsem byl přihlášený.
- [ ] Akce: 1–5 hvězdiček + nepovinný komentář. Organizátor (osoba nebo skupina): 1–5 hvězdiček.
- [ ] Organizátor vidí hodnocení a komentáře své akce; průměr je u jeho profilu / u skupiny.
- [ ] Organizátor hodnotí účastníky: všem najednou (hvězdičky + komentář), pak jednotlivce upraví (PO 4. 11.). Hodnocení účastníka i s komentářem je na jeho veřejném profilu.
- [ ] Potvrzená docházka není podmínkou hodnocení.

---

### US-10 Nahlášení uživatele nebo akce

`epic: důvěra` `priorita: MVP` `role: uživatel` · F-43

**Jako** uživatel, který narazí na spam nebo nevhodné chování, **chci** uživatele nebo akci nahlásit, **aby** to superadmin prověřil.

- [ ] „Nahlásit“ je u akce, profilu, skupiny a hodnocení; jen pro přihlášené.
- [ ] Vyberu důvod (spam, podvod, nevhodný obsah, jiné) a mohu připsat komentář.
- [ ] Nahlášení jde ke schválení superadminovi (US-19); samo nic neskryje.
- [ ] Nahlášený se nedozví, kdo ho nahlásil.

---

# Organizátor akce

### US-11 Založení akce s kapacitou

`epic: správa akce` `priorita: MVP` `role: organizátor` · F-15, F-16, F-19, F-06

**Jako** uživatel **chci** založit akci s minimálním a maximálním počtem lidí, **abych** sehnal lidi na svou aktivitu a hledající viděli, kolik jich chybí.

- [ ] Povinné: název, aktivita, místo na mapě, datum a čas, min. a max. počet, způsob přihlašování. Nepovinné: popis, cena, úroveň, vybavení.
- [ ] Způsob přihlašování: „Bez schválení“ (výchozí), nebo „Schvaluji přihlášky“. Viditelnost: veřejná / soukromá (jen přes odkaz).
- [ ] Minimum ≥ 1, maximum ≥ minimum; datum v minulosti nejde zadat.
- [ ] Akce ukazuje „Chybí ještě X“ do minima, pak „Y volných míst“ (české tvary: „1 volné místo“, „3 volná místa“; znění podle #189 a #195); počítají se schválení účastníci. Po naplnění maxima se přihlašování zavře.
- [ ] Po zveřejnění je veřejná akce v seznamu, na mapě a ve vyhledávání a aplikace nabídne „Sdílet odkaz“.
- [ ] Počet aktivních akcí není omezený.

---

### US-12 Schvalování a správa účastníků

`epic: účast` `priorita: MVP` `role: organizátor` `role: správce skupiny` · F-22, F-23, F-38

**Jako** organizátor **chci** vyřizovat žádosti, mít přehled účastníků a napsat jim, **abych** věděl, kdo přijde, a akci uřídil.

- [ ] Vidím čekající žádosti s profilem a zprávou; schválím nebo zamítnu jednotlivě i hromadně (při plné kapacitě schválit nejde).
- [ ] Vidím seznam schválených; účastníka mohu odebrat (dostane upozornění).
- [ ] Mohu poslat zprávu všem schváleným (e-mailem); chat u akce v MVP není.
- [ ] U akce skupiny to může dělat kterýkoli správce skupiny.

---

### US-13 Úprava a zrušení akce

`epic: správa akce` `priorita: MVP` `role: organizátor` `role: správce skupiny` · F-17

**Jako** organizátor **chci** akci upravit nebo zrušit, **aby** přihlášení měli aktuální informace.

- [ ] Údaje jde upravit do začátku akce; maximum nejde snížit pod počet schválených.
- [ ] Změna termínu nebo místa a zrušení (s povinným důvodem) pošlou přihlášeným e-mail.
- [ ] Zrušená akce zmizí z přehledu, přes odkaz je vidět se štítkem „Zrušeno“. Akce se nemaže, jen ruší.
- [ ] Aplikace akci sama neruší ani při nenaplnění minima.

---

### US-14 Tarify a placené funkce

`epic: monetizace` `priorita: MVP` `role: uživatel` `role: organizátor` `role: správce skupiny` · F-55, #354

**Jako** uživatel **chci** vidět, co mi placený tarif odemkne, a zkusit si ho „zaplatit“, **abych** věděl, za co platím.

- [ ] [návrh] Stránka tarifů s výčtem, co který tarif odemyká.
- [ ] Zamčená funkce ukáže, který tarif ji odemkne, s odkazem na tarify. Za paywall navrhujeme: akce jen pro členy skupiny (#70), hledání parťáka, propagaci a topování akce.
- [ ] Platba je simulovaná: formulář na číslo karty, platnost a CVC (nic se neukládá) a animace, že platba proběhla; pak se funkce odemkne.
- [ ] Paywall platí jen pro nově založené: akce jen pro členy, které skupiny založily dřív, zůstanou.

Evidence docházky (původně součást předplatného organizátora) je odložená.

---

### US-15 Topování a propagace akce

`epic: monetizace` `priorita: MVP` `role: organizátor` · F-54, F-78, #69, #104

**Jako** organizátor akce, které chybí lidé, **chci** akci topovat nebo propagovat, **aby** ji vidělo víc lidí.

- [ ] Topování (vyšší pozice v seznamu) a propagace (zobrazení relevantním uživatelům) jsou za paywallem (US-14).
- [ ] Topovaná akce je nahoře v seznamu a odlišená na mapě, vždy se štítkem „Topováno“, který nepůsobí jako reklama.
- [ ] Topování skončí začátkem nebo zrušením akce.

---

# Správce skupiny

### US-16 Založení skupiny a jmenování správců

`epic: skupiny` `priorita: MVP` `role: správce skupiny` · F-28

**Jako** organizátor pravidelné party **chci** založit úzce zaměřenou skupinu (např. „Fotbal Pardubice“) a přizvat další správce, **aby** nás hledající našli jako stálou partu a skupinu jsme mohli řídit společně.

- [ ] Skupinu založí každý uživatel s ověřeným e-mailem a stává se jejím správcem.
- [ ] Povinné: název, právě jedna aktivita, právě jedna lokalita, typ veřejná / neveřejná. Nepovinné: popis, obrázek.
- [ ] Stránka skupiny ukazuje aktivitu, lokalitu, správce, počet členů a nadcházející akce; skupiny jdou najít ve vyhledávání.
- [ ] Správce může jmenovat dalšího člena správcem; všichni správci mají stejná práva. Poslední správce se role vzdát nemůže.
- [ ] Správce může skupinu upravit nebo deaktivovat. Skupina se nemaže ani neruší: zmizí z hledání, nejde se do ní přidat, členové dostanou upozornění, nadcházející akce skupiny se zruší a proběhlé zůstanou v historii.

---

### US-17 Členství ve veřejné a neveřejné skupině

`epic: skupiny` `priorita: MVP` `role: uživatel` `role: správce skupiny` · F-30, F-31

**Jako** uživatel **chci** se přidat do skupiny, **abych** viděl její akce a hlásil se na ně; **jako** správce **chci** u neveřejné skupiny rozhodnout, koho přijmu.

- [ ] Veřejná skupina: „Přidat se“ a jsem rovnou členem.
- [ ] Neveřejná skupina: „Požádat o členství“ s nepovinnou zprávou; kterýkoli správce žádost schválí nebo zamítne a žadatel dostane upozornění.
- [ ] Správce může člena odebrat nebo ve skupině zablokovat (nevidí akce skupiny, ani veřejné, a nemůže se znovu přidat); blokaci může zrušit a zablokovat jde i žadatele o členství.
- [ ] Odebraný i zablokovaný se to dozví v aplikaci i e-mailem (#63, PO 5. 12.).
- [ ] Neveřejná skupina je vidět ve vyhledávání; schvaluje se jen přidání.
- [ ] Člen může ze skupiny kdykoli odejít.

---

### US-18 Akce skupiny

`epic: skupiny` `priorita: MVP` `role: správce skupiny` · F-28, F-15

**Jako** správce skupiny **chci** zakládat akce jménem skupiny, **aby** je členové viděli a hlásili se na ně.

- [ ] Akci skupiny založí kterýkoli správce stejně jako v US-11; aktivita je předvyplněná a zamčená podle skupiny.
- [ ] Jako organizátor je u akce uvedena skupina s proklikem na její stránku; spravovat ji může kterýkoli správce (US-12 až US-14).
- [ ] Volím, zda je akce jen pro členy, nebo veřejná.
- [ ] Členové dostanou upozornění na novou akci a hlásí se na ni sami (automaticky přihlášení nejsou).

---

# Superadmin

### US-19 Vyřízení nahlášení a zásah

`epic: důvěra` `priorita: MVP` `role: superadmin` · F-43, F-44

> **První nástřel (sprint 4, PO 10. 11.):** bez fronty nahlášení. Superadmin upraví nebo deaktivuje jakoukoli akci přímo z jejího detailu. Deaktivace akci skryje (`status = hidden`) a jde vrátit, není to zrušení. Blokace uživatelů je volitelný bonus, další funkce přibývají postupně (B-063).

**Jako** superadmin **chci** vidět nahlášení na jednom místě a rozhodnout o zásahu, **abych** rychle řešil spam a porušení pravidel.

- [ ] Administrace je dostupná jen roli superadmin.
- [ ] Fronta ukazuje typ (uživatel, akce, skupina, hodnocení), důvod, komentář, počet nahlášení a odkaz na obsah.
- [ ] Nahlášení zamítnu, nebo schválím a provedu zásah s důvodem: zablokovat uživatele / skrýt nebo smazat akci / smazat hodnocení.
- [ ] Zablokovaný se nepřihlásí a jeho nadcházející akce se zruší s upozorněním přihlášeným; organizátor smazané akce dostane důvod.
- [ ] Zásah jde vrátit; historie ukazuje, kdo a jak rozhodl.

---

# Sprint 4 (PO 10. 11.)

### US-20 Onboarding po registraci

`epic: účet` `priorita: MVP` `role: uživatel` · Figma B-08 / B-08d, B-013

**Jako** nový uživatel **chci** hned na začátku nastavit svou lokalitu a zájmy, **abych** viděl akce, které mě zajímají.

- [ ] Průvodce `/vitej` po krocích se otevře při prvním přihlášení: po registraci e-mailem až po ověření e-mailu, přes Google hned.
- [ ] Domovská lokalita předvyplněná odhadem, jde změnit; zájmy výběrem jako ve filtru aktivit.
- [ ] Po dokončení uvidím akce podle nastavení; „Teď ne“ průvodce přeskočí a znovu se nenabízí, vše jde změnit v profilu.

---

### US-21 Centrum upozornění v aplikaci

`epic: komunikace` `priorita: MVP` `role: uživatel` `role: organizátor` · #86, B-044

**Jako** uživatel **chci** v aplikaci vidět, co se stalo s mými akcemi, skupinami a přáteli, **abych** nemusel hledat v e-mailu.

- [ ] Zvonek s počtem nepřečtených a centrum upozornění.
- [ ] Upozornění je krátká zpráva („Na tvou akci se přihlásil…“) s proklikem na detail.
- [ ] Které události upozornění vyvolají a jak zní, rozhodl tým (`docs/navrh-upozorneni.md`); ke stejným událostem chodí e-mail (US-08).

---

### US-22 Přátelé

`epic: hledání lidí` `priorita: MVP` `role: uživatel` · B-017, navazuje na B-014

**Jako** uživatel **chci** se propojit s lidmi, které znám, **abych** viděl, kam chodí.

- [ ] Veřejný profil vidí kdokoli, přátelé vidí víc (osobní profil).
- [ ] Na veřejném profilu „Přidat do přátel“; žádost přijde jako upozornění (US-21) a jde přijmout nebo odmítnout.
- [ ] Sekce „Lidé, které znám“; u přítele vidím akce, na které jde.

---

### US-23 Oblíbené akce

`epic: účast` `priorita: MVP` `role: uživatel` · F-27, #80, B-090

**Jako** hledající **chci** si akci uložit do oblíbených, i když na ni zatím nejdu, **abych** ji později snadno našel.

- [ ] Na kartě a detailu akce jde akci přidat do oblíbených a odebrat (jen přihlášený).
- [ ] Oblíbené akce najdu v Moje (proběhlé a zrušené jsou odlišené).

---

### US-24 Podobné akce

`epic: objevování` `priorita: MVP` `role: návštěvník` `role: uživatel` · #351, B-091

**Jako** hledající **chci** u detailu akce vidět podobné akce, **abych** našel alternativu, když mi tahle nevyhovuje.

- [ ] Detail akce má sekci „Podobné akce“ s nadcházejícími akcemi stejné aktivity, seřazenými podle vzdálenosti (kritéria v #351).

---

### US-25 Najdi parťáka

`epic: hledání lidí` `priorita: MVP` `role: uživatel` · F-35, #84, #347, B-092

**Jako** uživatel **chci** procházet lidi v okolí s podobnými zájmy, **abych** našel parťáka na koníček.

- [ ] Vidím lidi v dosahu s podobnými aktivitami a procházím je swipem ve stylu Tinderu.
- [ ] [návrh] Výběr počítá i se společně navštívenými akcemi.
- [ ] Funkce je za paywallem (US-14).

---

### US-26 Přezdívka a celé jméno

`epic: účet` `epic: důvěra` `priorita: MVP` `role: uživatel` · #346, B-093

**Jako** uživatel **chci**, aby mé celé jméno viděli jen lidé, se kterými mám co dělat (PO 16. 11.: anonymizace).

- [ ] Přezdívku vidí všichni; celé jméno jen organizátor akce, na kterou jsem se přihlásil, správce skupiny, ve které jsem, a přátelé.

---

### US-27 Pozvánka do aplikace od kamaráda

`epic: účet` `priorita: MVP` `role: uživatel` · #406, #554, B-094

**Jako** uživatel **chci** pozvat kamaráda do HobbyHubu vlastním odkazem, **abychom** se po jeho registraci snadno propojili a mohli spolu chodit na akce.

- [ ] [návrh] Odkaz vede na můj profil s rozmazaným „Kam jde“, kamarád při registraci vidí, kdo ho zve, a v onboardingu mi může poslat žádost o přátelství, kterou já schválím nebo odmítnu (PO 29. 11.). Kritéria jsou v #406 a #554.

---

### US-28 Pozvánka do skupiny odkazem

`epic: skupiny` `priorita: MVP` `role: správce skupiny` · #352, B-095

**Jako** správce skupiny **chci** poslat odkaz s pozvánkou do skupiny, **aby** pozvaný nemusel čekat na schválení.

- [ ] Kdo přijde přes pozvánku od správce, nemusí čekat na schválení.
