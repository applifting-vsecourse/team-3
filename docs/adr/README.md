# Architektonická rozhodnutí (ADR)

Krátké záznamy o tom, **proč** je něco v kódu uděláno právě takhle. Kód říká co, komentář u funkce proč tam, ADR proč v celé aplikaci a co jsme zvažovali. Vznikly z code review #1 (#574, BE-5, #594): rozhodnutí, která agenti i lidé jinak dohledávají z komentářů po souborech.

Záznam je krátký (jedna obrazovka) a má vždy: **Kontext** (jaký problém), **Rozhodnutí**, **Důsledky** (co to stojí a co hlídat) a **Zvažované jinak**. Nový záznam dostane další číslo; starý se nepřepisuje, nahradí ho nový se stavem „Nahrazuje 000X“.

| #                                     | Rozhodnutí                                                      |
| ------------------------------------- | --------------------------------------------------------------- |
| [0001](0001-zamek-akce.md)            | Přihlášky, žádosti a úpravy akce serializuje zámek řádku akce   |
| [0002](0002-zamek-skupiny.md)         | Změny členství a správy skupiny serializuje zámek řádku skupiny |
| [0003](0003-dorucovani-upozorneni.md) | Okamžitá upozornění v paměti, plánovaná s evidencí v databázi   |
| [0004](0004-smazani-uctu.md)          | Smazání účtu anonymizuje řádek uživatele, nemaže ho             |

Kdy napsat nový: když se rozhodneš mezi dvěma přístupy, které by příští člověk (nebo agent) čekal jinak, nebo když oprava souběhu, bezpečnosti či údajů mění pravidlo pro všechny další změny.
