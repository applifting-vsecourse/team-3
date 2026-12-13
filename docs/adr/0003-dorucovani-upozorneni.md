# 0003 – Okamžitá upozornění v paměti, plánovaná s evidencí v databázi

Stav: přijato (zapsáno zpětně, #594). Otevřená otázka na konci.

## Kontext

Aplikace posílá dvojí e-mail a upozornění v centru. První druh je odpověď na akci uživatele (schválení žádosti, zrušení akce, zpráva organizátora). Druhý druh vzniká časem (výzva k hodnocení po akci, připomínky před akcí, nevyřízená žádost po začátku akce). Provoz je jedna až několik instancí backendu, bez fronty zpráv, a doménová operace nesmí selhat kvůli e-mailu.

## Rozhodnutí

- **Okamžitá upozornění** (`NotificationService.notify`) se vrátí hned a nikdy nevyhodí chybu. Odeslání se naplánuje přes `setImmediate` až po zápisu a ve stejném procesu. Selhání jednoho příjemce se zaloguje (id uživatele a druh chyby, nikdy adresa ani text poskytovatele) a ostatní dostanou svoje. Centrum upozornění se zapíše před e-mailem, takže vypnutý e-mail nebo selhání transportu o upozornění v aplikaci nepřipraví.
- **Plánovaná upozornění** (`RatingInvitationService`, `EventReminderService`, `ExpiredRequestService`) běží plánovačem každých 15 minut a jednou po startu. Co se kdy má poslat, je čistá funkce nad stavem databáze. Každé odeslání má řádek v `NotificationLog` s deterministickým klíčem: rezervace je atomický podmíněný zápis (jedna instance dostane práci), nejvýš tři pokusy, `sentAt` se vyplní až po přijetí transportem a po pádu rezervace za hodinu vyprší. Před každým odesláním se stav načte znovu.

## Důsledky

- Okamžité upozornění se při pádu nebo restartu, který přijde mezi zápisem a odesláním, ztratí a nezkouší se znovu. Je to vědomé omezení (README modulu notification).
- Plánované upozornění přečká restart i víc instancí, ale není přesně jednou: transport a zápis `sentAt` nemají společnou transakci, takže pád po přijetí zprávy poskytovatelem může po vypršení rezervace dát duplicitu.
- Nové upozornění, které vzniká časem, patří do plánovače s `NotificationLog` a klíčem; nové upozornění jako odpověď na akci uživatele do `notify`. Neposílat e-mail přímo z doménové služby.

## Otevřená otázka (tým)

Zrušení akce nebo skupiny se po restartu ztratí, přitom je pro účastníky důležitější než připomínka. Varianty: ponechat (nízká pravděpodobnost, restart trvá sekundy), nebo okamžitá upozornění s doručením zapsat do `NotificationLog` a nedoručená dohnat plánovačem. Druhé je samostatná issue, tady se nemění nic.

## Zvažované jinak

- **Fronta zpráv (BullMQ, Redis):** spolehlivé doručení, ale další služba v provozu pro aplikaci, která e-maily posílá v desítkách za den.
- **Odeslat v transakci akce:** pomalý transport by držel zámky (ADR 0001, 0002) a jeho selhání by shodilo operaci uživatele.
