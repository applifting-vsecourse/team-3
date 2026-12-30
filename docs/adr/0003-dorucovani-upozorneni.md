# 0003 – Okamžitá upozornění v paměti, plánovaná s evidencí v databázi

Stav: přijato (zapsáno zpětně, #594). Otázku ke ztraceným upozorněním o zrušení tým rozhodl 13. 12. a po code review #2 doplnil 15. 12., viz konec.

## Kontext

Aplikace posílá dvojí e-mail a upozornění v centru. První druh je odpověď na akci uživatele (schválení žádosti, zrušení akce, zpráva organizátora). Druhý druh vzniká časem (výzva k hodnocení po akci, připomínky před akcí, nevyřízená žádost po začátku akce). Provoz je jedna až několik instancí backendu, bez fronty zpráv, a doménová operace nesmí selhat kvůli e-mailu.

## Rozhodnutí

- **Okamžitá upozornění** (`NotificationService.notify`) se vrátí hned a nikdy nevyhodí chybu. Odeslání se naplánuje přes `BackgroundWork` až po zápisu a ve stejném procesu. Selhání jednoho příjemce se zaloguje (id uživatele a druh chyby, nikdy adresa ani text poskytovatele) a ostatní dostanou svoje. Centrum upozornění se zapíše před e-mailem, takže vypnutý e-mail nebo selhání transportu o upozornění v aplikaci nepřipraví.
- **Plánovaná upozornění** (`RatingInvitationService`, `EventReminderService`, `ExpiredRequestService`) běží plánovačem každých 15 minut a jednou po startu. Co se kdy má poslat, je čistá funkce nad stavem databáze. Každé odeslání má řádek v `NotificationLog` s deterministickým klíčem: rezervace je atomický podmíněný zápis (jedna instance dostane práci), nejvýš tři pokusy, `sentAt` se vyplní až po přijetí transportem a po pádu rezervace za hodinu vyprší. Před každým odesláním se stav načte znovu.

## Důsledky

- Okamžité upozornění se při pádu, který přijde mezi zápisem a odesláním, ztratí a nezkouší se znovu. Je to vědomé omezení (README modulu notification). Při nasazení na něj backend počká: na SIGTERM nejdřív dokončí rozesílání, pak zavře HTTP server a nakonec odpojí databázi, na rozesílání čeká nejdéle 8 s od SIGTERM (`BackgroundWork`, viz níže). E-maily jdou po jednom, takže u akce s mnoha účastníky se část za tu dobu poslat nestihne. Upozornění v centru mají i tak všichni, zapisují se před e-maily.
- Plánované upozornění přečká restart i víc instancí, ale není přesně jednou: transport a zápis `sentAt` nemají společnou transakci, takže pád po přijetí zprávy poskytovatelem může po vypršení rezervace dát duplicitu. Nasazení na rozesílaný e-mail i jeho zápis počká (`BackgroundWork.step`, stejný strop 8 s), další už nezačne a zbytek dávky pošle běh po startu.
- Nové upozornění, které vzniká časem, patří do plánovače s `NotificationLog` a klíčem; nové upozornění jako odpověď na akci uživatele do `notify`. Neposílat e-mail přímo z doménové služby, výjimky jsou níže.

## Rozhodnutí týmu: upozornění o zrušení (13. 12., #594)

Zrušení akce nebo skupiny se po restartu ztratí, přitom je pro účastníky důležitější než připomínka (otázka 1 z code review #1, #574). **Ponecháváme**: ztratí se jen při pádu nebo restartu mezi zápisem a odesláním a restart trvá sekundy. Zapsat okamžitá upozornění s doručením do `NotificationLog` a nedoručená dohnat plánovačem je správná oprava, ale víc práce, než se vejde do posledního sprintu. Kdyby se to mělo měnit, je to samostatná issue.

## Doplněno po code review #2 (15. 12., #763)

Restart není výjimka: backend se restartuje při každém sloučení do `main` (od 1. 12. 75krát), takže okno ztráty bylo každé nasazení, ne jen pád. Proto `main.ts` zapíná shutdown hooks Nestu a `notify` spouští doručení přes `BackgroundWork`. Na SIGTERM se nejdřív počká, až doběhnou rozběhnutá doručení. HTTP server při tom dál odpovídá: proxy může posílat požadavky, dokud kontejner neskončí, a na zavřeném portu by každý skončil chybou. Pak se server zavře (otevřené požadavky doběhnou), `PrismaService` počká na doručení, která stihly spustit ty poslední, a teprve potom se odpojí od databáze. Obě čekání mají dohromady strop 8 s od SIGTERM (Docker posílá SIGKILL po 10 s). Na druhé čeká Prisma, ne `NotificationService`, protože Nest volá shutdown hooky podle hloubky modulu v grafu importů a to žádný modul neřídí. Ztráta zůstává při pádu procesu a u e-mailů, které se do 8 s nestihnou, evidence v `NotificationLog` pro okamžitá upozornění se tím nemění.

## Transakční e-maily mimo `notify` (28. 12., #763)

Čtyři e-maily posílá doménová služba sama: blokace účtu, skrytí skupiny superadminem, potvrzení platby a pozvánka do skupiny. `notify` je pro ně špatné místo: píše do centra upozornění a řídí se nastavením příjemce, jenže zablokovaný uživatel se do aplikace nedostane, `notify` ho mezi příjemci vynechává, doklad o platbě a rozhodnutí superadmina musí přijít i s vypnutými e-maily a pozvaný člověk nemusí mít účet.

- **Blokace, skrytí skupiny a platba** běží přes `BackgroundWork`: požadavek na poštovní server nečeká a nasazení na odeslání počká. Neúspěch se jen zaloguje a nezkouší se znovu, operace platí i bez e-mailu.
- **Pozvánka do skupiny** se posílá v požadavku: správce se musí hned dozvědět, že neodešla, a nepovedená pozvánka se smaže, aby se nepočítala do limitu.

Nový e-mail patří do `notify`. Mimo něj jen tehdy, když ho musí dostat i člověk bez účtu, zablokovaný nebo s vypnutými e-maily, a pak přes `BackgroundWork`, pokud na výsledek nečeká ten, kdo ho poslal.

## Zvažované jinak

- **Fronta zpráv (BullMQ, Redis):** spolehlivé doručení, ale další služba v provozu pro aplikaci, která e-maily posílá v desítkách za den.
- **Odeslat v transakci akce:** pomalý transport by držel zámky (ADR 0001, 0002) a jeho selhání by shodilo operaci uživatele.
