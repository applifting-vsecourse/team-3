# HobbyHub – dokumentace

Rozcestník podkladů k projektu. Agent i lidé začínají tady.

## Zadání a rozsah

| Dokument                                                     | Co v něm je                                                                                                                                  |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [HobbyHub_User_Stories_MVP.md](HobbyHub_User_Stories_MVP.md) | User stories US-01 až US-19 s akceptačními kritérii (zdroj pro issues `user story`)                                                          |
| [../BACKLOG.md](../BACKLOG.md)                               | Rozpad stories na úkoly B-0xx pro agenta, pořadí a závislosti                                                                                |
| [zapis-planning-sprint2.md](zapis-planning-sprint2.md)       | Zápis z planningu s PO 13. 10. 2026 a změny ze standupu 19. 10.: happy path a scope sprintu 2                                                |
| [zapis-planning-sprint3.md](zapis-planning-sprint3.md)       | Zápis z planningu s PO 28. 10. 2026: životní cyklus akce, scope a rozhodnutí sprintu 3                                                       |
| [zapis-planning-sprint4.md](zapis-planning-sprint4.md)       | Zápis z planningu s PO 10. 11. 2026: zpětná vazba ke sprintu 3, scope a rozhodnutí sprintu 4                                                 |
| [zapis-refinement-sprint4.md](zapis-refinement-sprint4.md)   | Zápis z refinementu s PO 16. 11. 2026: rozhodnutí, změny v backlogu a proč, návrhy týmu na vylepšení                                         |
| [zapis-planning-sprint5.md](zapis-planning-sprint5.md)       | Zápis z planningu s PO 25. 11. 2026: scope sprintu 5, výtky PO ke sprintu 4, MVP mimo scope                                                  |
| [scope-sprintu-6.md](scope-sprintu-6.md)                     | Scope sprintu 6 (8. 12. 2026, upraveno 16. 12.): dodělat a vymazlit, monetizace s PO, code review #2, nápady na features, „Jak se akce plní“ |
| [navrh-upozorneni.md](navrh-upozorneni.md)                   | Upozornění v aplikaci (#86): události, texty, chování centra a rozhodnutí k potvrzení PO                                                     |
| [design-rozhodnuti.md](design-rozhodnuti.md)                 | Kde se design vědomě liší od wireframů a proč                                                                                                |
| [ux-audit.md](ux-audit.md)                                   | UX audit a nový brand (#173): rozhodnutí, pravidla úvodní stránky a hodnocení, hlas aplikace, přehled obrazovek ve Figmě                     |
| [datovy-model.md](datovy-model.md)                           | Datový model MVP: ER diagram, přehled tabulek a pravidla, která hlídá backend                                                                |
| [prihlaseni-pres-google.md](prihlaseni-pres-google.md)       | Jak zapnout přihlášení přes Google: OAuth klient v Google Cloud Console a proměnné v Coolify                                                 |
| [staging-auth-mail.md](staging-auth-mail.md)                 | Google přihlášení a skutečné e-maily na stagingu (#165): co kde nastavit a na co dát pozor                                                   |
| [tarify-a-topovani.md](tarify-a-topovani.md)                 | Tarify, topování a promování: zapnutí, testovací karta a průchod pro demo (#354, #69, #104)                                                  |
| [adr/](adr/README.md)                                        | Architektonická rozhodnutí: zámky akce a skupiny, doručování upozornění, smazání účtu (#594)                                                 |
| [bezpecnostni-audit.md](bezpecnostni-audit.md)               | Bezpečnostní audit: Node.js a balíčky, nálezy v kódu, závažnost a stav                                                                       |
| Feature breakdown v3.4                                       | `HobbyHub_Feature_Breakdown_FINAL_sablona.xlsx` ve sdílené složce „Agilni vyvoj“ (čísla F-xx)                                                |

## Odkazy

- **Board sprintu:** https://github.com/orgs/applifting-vsecourse/projects/16
- **Design a design systém (Figma):** https://www.figma.com/design/dGYGqD8BjC1rYlbfjCpxWD/HobbyHub-design
- **Lo-fi wireframy (Figma, aktualizované 20. 10.):** https://www.figma.com/design/A6v5ZPmNULBOXfz1uBAcVd/HobbyHub-wireframy
- **Sitemapa (FigJam):** https://www.figma.com/board/fPmS1iWbq2EAYS4uNJeemW/HobbyHub-sitemapa?node-id=103-648 (v3)
- **Feature breakdown v3.4:** https://vse-my.sharepoint.com/:x:/r/personal/mita05_vse_cz/_layouts/15/Doc.aspx?sourcedoc=%7B0BD89393-AE98-496B-8A9A-9AAD68E51119%7D&file=HobbyHub_Feature_Breakdown_FINAL_sablona.xlsx&action=default&mobileredirect=true&share=cQqTk9gLmK5rSYqamq1o5REZEgUClNZoRR7RsjYRRJYgXF5iKg
- Starší verze: design a wireframy do 19. 10. jsou ve Figmě na stránkách „Archiv – v1“, sitemapa v2 na stránce „v2 Hackathon“.
- **UI pravidla pro kód:** [../DESIGN.md](../DESIGN.md), konvence repa a pravidla pro agenty: [../AGENTS.md](../AGENTS.md)

## Jak s tím pracujeme

1. User story = issue se štítkem `user story`, úkoly B-0xx jsou její sub-issues.
2. Úkol bere ten, kdo si ho přiřadí (Assignee) a přesune do In progress.
3. Jeden úkol = jeden PR s `Refs #číslo` v popisu, ne `Closes` (issue zavírá PO po akceptaci na stagingu); PR projde review nezávislým agentem (`/review-branch`) a schválí ho spoluhráč.
4. Hotové se nasazuje na staging průběžně, ne až před demem.
