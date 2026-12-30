# Měsíc v kostce (`/api/recaps`)

Osobní přehled skončeného měsíce, s Plus i celého roku. Vidí ho jen přihlášený uživatel sám, čí je, určuje relace.

| Endpoint | Co vrací |
| --- | --- |
| `GET /api/recaps` | skončené měsíce (nejvýš 12) a roky, kdy už měl účet |
| `GET /api/recaps/2026-11` | Měsíc v kostce |
| `GET /api/recaps/2026` | Rok v kostce, jen s Plus (`402 PLUS_REQUIRED`) |

Období, které ještě běží nebo skončilo před registrací, je `404 RECAP_NOT_FOUND`. Při vypnutém `PREMIUM_ENABLED` roky nejsou.

## Co se počítá

- Akce, které se konaly: zveřejněné, skončené a s dosaženým minimem (stejné pravidlo jako u hodnocení). Zrušené, skryté a nenaplněné ne.
- „Byl na akci“ = schválená účast. Docházka se nesleduje.
- Akce patří do měsíce, ve kterém začala, podle pražského času.
- Hodiny jsou jen z akcí, které mají konec. Kilometry jsou vzdušnou čarou z domovské lokality, jedním směrem.
- Vlastní akce se počítají zvlášť (`organizing`), mezi navštívené jen s vlastní účastí.
- Persona je první z `RECAP_PERSONAS`, která sedí (`personaOf`).

## Soukromí

- Jmenují se jen přátelé, ostatní jsou počet. Celé jméno podle modulu `person`.
- Místo je jen lokalita, nikdy adresa.
- „Tohle ti uteklo“ jsou jen veřejné akce, které jsou i v Akce › Proběhlé, bez skupin, které uživatele zablokovaly.

## Doručení

1. den v měsíci v 9:00 dostane každý upozornění a e-mail (`RecapDeliveryService`). Do 3. dne se jen dohání, co nevyšlo. Každému jednou, hlídá to odesílací log. E-mail má vlastní vypínač „Měsíc v kostce“ a nechodí tomu, kdo nikde nebyl a nic v okolí nepropásl. Nováček místo gauče dostane uvítání, a jen když je kam ho poslat.

## Zdarma a Plus

Zdarma je celý měsíc i sdílení. Plus přidává srovnání s minulým obdobím (`previous`) a Rok v kostce.
