# Měsíc v kostce (`/api/recaps`)

Osobní přehled skončeného měsíce i celého roku, pro každého přihlášeného. Vidí ho jen přihlášený uživatel sám, čí je, určuje relace.

| Endpoint | Co vrací |
| --- | --- |
| `GET /api/recaps` | skončené měsíce (nejvýš 12) a roky, kdy už měl účet |
| `GET /api/recaps/2026-11` | Měsíc v kostce |
| `GET /api/recaps/2026` | Rok v kostce |

Období, které ještě běží nebo skončilo před registrací, je `404 RECAP_NOT_FOUND`.

## Co se počítá

- Akce, které se konaly: zveřejněné, skončené a s dosaženým minimem (stejné pravidlo jako u hodnocení). Zrušené, skryté a nenaplněné ne.
- „Byl na akci“ = schválená účast. Docházka se nesleduje.
- Akce patří do měsíce, ve kterém začala, podle pražského času.
- Hodiny jsou jen z akcí, které mají konec. Kilometry jsou vzdušnou čarou z domovské lokality, jedním směrem.
- Vlastní akce se počítají zvlášť (`organizing`), mezi navštívené jen s vlastní účastí.
- Persona je první z `RECAP_PERSONAS`, která sedí (`personaOf`). K roli pořadatele stačí v měsíci dvě uskutečněné vlastní akce. Za rok musí jejich počet navíc odpovídat alespoň polovině počtu účastí. Objevitel za měsíc vyzkouší aspoň tři různé aktivity, za rok aspoň šest.

## Soukromí

- Jmenují se jen přátelé, ostatní jsou počet. Celé jméno podle modulu `person`.
- Místo je jen lokalita, nikdy adresa.
- „Tohle ti uteklo“ začíná nejdřív registrací a jsou v něm jen veřejné akce, které jsou i v Akce › Proběhlé, bez skupin, které uživatele zablokovaly. Vynechává vlastní akce, potvrzené účasti, čekající i zamítnuté žádosti a akce, ze kterých pořadatel uživatele odebral. Stejný filtr platí pro počty v e-mailu.

## Doručení

1. den v měsíci v 9:00 dostane každý upozornění a e-mail (`RecapDeliveryService`). Do 3. dne se jen dohání, co nevyšlo. Hlídá to odesílací log: upozornění přijde každému jednou, e-mail taky, jen po pádu mezi přijetím zprávy a zápisem do logu může výjimečně přijít dvakrát ([ADR 0003](../../../../../docs/adr/0003-dorucovani-upozorneni.md)). Adresa, stav účtu a vypínač se čtou znovu těsně před odesláním. E-mail má vlastní vypínač „Měsíc v kostce“ a nechodí tomu, kdo nikde nebyl a nic v okolí nepropásl. Nováček místo gauče dostane uvítání, a jen když je kam ho poslat.

V lednu upozornění a případný e-mail za prosinec zvou i na rok v kostce. Banner v Moje › Akce otevírá prosinec i celý rok samostatně.

## Zdarma a Plus

Měsíc i Rok v kostce včetně srovnání s minulým obdobím (`previous`) a sdílení má každý přihlášený zdarma. Po kartě „S kým příště?“ z nejčastější aktivity (`activities[0]`) uvidí lidé s tarifem Free při zapnutém prodeji čtyři přeskočitelné výhody Plus. Topování vychází z nenaplněných veřejných akcí (`organizing.toppable`), promování ukazuje dosah v okolí, třetí karta vysvětluje akce jen pro členy skupiny a poslední výhoda porovnává denní limit žádostí o přátelství. Limity a cenu bere frontend z `GET /api/plans`. Jen poslední výhoda nabízí nákup. Po ní následuje sdílení, ke kterému se lidé s Plus dostanou rovnou z karty o parťácích.
