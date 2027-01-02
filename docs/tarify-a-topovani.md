# Tarify, topování a promování: zapnutí a demo (#354, #69, #104)

Tarify Free a Plus, simulovaná platba kartou, topování a promování akcí jsou za jedním přepínačem: `PREMIUM_ENABLED` v backendu a `VITE_PREMIUM_ENABLED` ve frontendu, oba vždy stejně. Pravidla a API popisuje [README modulu `premium`](../apps/backend/src/modules/premium/README.md).

## Lokálně

Zapnuté v `.env.example` obou aplikací (`true`), takže `pnpm dev` ho dá do nově vytvořených `.env`. Existující `apps/backend/.env` a `apps/frontend/.env` si uprav ručně:

```
# apps/backend/.env
PREMIUM_ENABLED=true
# apps/frontend/.env
VITE_PREMIUM_ENABLED=true
```

Po změně jsou potřeba migrace `20261130140000_premium_toppings`, `20261204000000_event_promotions`, `20261206020000_payment_type_subscription_year`, `20261230130000_starter_credits` a `20270102150000_plus_month_from_purchase` (`pnpm backend prisma:migrations:run`, `pnpm dev` ji pustí sám) a restart obou serverů (Vite čte `VITE_` proměnné při startu).

## Staging

Na stagingu je zapnuté od 30. 11. 2026. Proměnné se do obrazů zapékají při buildu v `deploy.yml` (Coolify proměnné týmu měnit nejdou), takže o všem rozhoduje jedna proměnná repozitáře. Zapnutí:

1. GitHub › Settings › Secrets and variables › Actions › Variables › **New repository variable**: `PREMIUM_ENABLED` = `true`.
2. Spustit workflow **Build & Deploy** (Actions › Build & Deploy › Run workflow), nebo počkat na další merge do `main`.

Backend dostane `PREMIUM_ENABLED`, frontend `VITE_PREMIUM_ENABLED` ze stejné proměnné, takže se nerozjedou. Migrace proběhne při startu backendu (`migrate deploy`). Vypnutí: proměnnou smazat nebo dát `false` a nasadit znovu; zaplacené Plus, topování a promování zůstanou v databázi, jen se neuplatní: všichni mají Free, žádná akce není „Topováno“ ani „Promováno“, nic se v seznamech, na úvodní stránce a na mapě nepředřazuje (API vrací `isPromoted: false` a `isRecommended: false`) a plánovač promování nic neposílá. Po zapnutí topování a promování, které ještě neuplynuly, zase platí.

## Demo

- **Platba je simulovaná, nic se neplatí.** Projde jen testovací karta `4242 4242 4242 4242`, platnost libovolná budoucí (např. `12/34`), CVC libovolné tři číslice. `4000 0000 0000 0002` banka zamítne. Jiné číslo aplikace odmítne, aby do dema nikdo nezadával svou kartu. Čísla jsou z dokumentace Stripe (https://docs.stripe.com/testing).
- Údaje z karty se nikde neukládají ani nelogují; v databázi je jen platba (částka, typ, stav).
- Zdarma na začátek (#797, potvrzeno 31. 12. 2026): každý účet včetně dříve založených má jednou 3 topování, 1 promování a 3 akce skupiny jen pro členy, i bez Plus a bez platby. Vidí je v Můj profil › Tarif. „Zviditelnit akci“ na vlastní akci ukáže „Na začátek máš 3 topování zdarma“ › Potvrdit. Ve formuláři akce skupiny je u „Kdo akci uvidí“ „Zbývají ti 3 akce jen pro členy zdarma“. Placenou cestu ukáže účet, který je už použil: další topování se koupí, čtvrtá akce jen pro členy chce Plus.
- Průchod: Můj profil › Tarif › Zobrazit tarify › Měsíčně / Ročně › Pořídit Plus › zaplatit → v profilu „Plus do …“ a 3 topování z tarifu navíc k těm zdarma. Ročně (1 490 Kč) prodlouží Plus o 12 kalendářních měsíců, měsíčně (149 Kč) o jeden; volba jde přepnout i na stránce platby. 3 topování a 1 promování z Plus se doplní vždycky po měsíci ode dne nákupu: koupeno 22. 10., další 22. 11. Prodloužení den nemění. Kdo měl Plus už před touhle změnou, tomu se doplňuje dál 1. den v měsíci, dokud mu Plus neskončí.
- Po zaplacení přijde e-mail „Platba proběhla“: co se koupilo, částka a u Plus do kdy platí, s poznámkou, že platba byla simulovaná. Lokálně bez `RESEND_API_KEY` a SMTP ho backend jen vypíše do konzole. Opakované potvrzení stejné platby druhý e-mail nepošle a nepovedené odeslání platbu nezruší (jen varování v logu). Na detailu vlastní akce „Zviditelnit akci“ › záložka „Topovat“ › Potvrdit → akce je v seznamu Akce s lokalitou a na úvodní stránce té lokality mezi prvními se štítkem „Topováno“. Bez topování dialog nabídne Plus nebo jedno topování; platí se přímo v něm a po zaplacení se pokračuje tamtéž.
- Promování (#104): na detailu vlastní akce, které by i po schválení všech žádostí chyběli lidé, „Promovat akci“ v tmavé kartě s cenou nebo zůstatkem vedle tlačítka. Když žádosti na minimum stačí, má přednost „Vyřídit žádosti“. Bez karty vede k promování „Zviditelnit akci“ › záložka „Promovat“ › Promovat. Jedno je zdarma na začátek, Plus má 1 promování měsíčně, další jde koupit za 99 Kč. Lidé, kteří mají aktivitu akce v zájmech a domovskou lokalitu do 25 km, ji 3 dny vidí na úvodní stránce své lokality v „Podle tvých zájmů“ (případně „Kousek od tebe“) se štítkem „Promováno“ a dostanou upozornění „Promovaná akce podle tvých zájmů kousek od tebe: …“ (nejvýš 200 nejbližších). E-mail jen se zapnutým „Promované akce v okolí“ v nastavení e-mailů (výchozí vypnutý) a nejvýš jeden za 7 dní. Upozornění a e-maily posílá plánovač hned po promování a pak každých 15 minut.
- Co běží a dokdy: v Moje › Pořádám má karta štítek „Topováno do …“ nebo „Promováno do …“, detail akce řádek „Topování“ a „Promování“ (obojí vidí jen organizátor) a přehled „Topované a promované akce“ i s tím, co už skončilo: u každé akce je, kolik lidí se od zapnutí přihlásilo, a akce, které lidé pořád chybí, má „Zviditelnit akci“. Přehled je hotová komponenta pro stránku HobbyHub Plus (otevírá se z nabídky pod avatarem vedle Nastavení, není to záložka v Můj profil); stránku přidá #791.
- Zrušení akce: běžící topování se vrátí vždycky, promování jen když o něm ještě nikdo nedostal upozornění. Plánovač ho pošle hned, takže se promování v praxi vrátí jen u akce, které v okolí nikdo vhodný není. Okno „Zrušit akci“ to u promované akce řekne předem.
