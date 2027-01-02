# Tarify, topování a promování: zapnutí a demo (#354, #69, #104)

Tarify Free a Plus, testovací platby přes Stripe nebo simulovanou kartou, topování a promování akcí jsou za jedním přepínačem: `PREMIUM_ENABLED` v backendu a `VITE_PREMIUM_ENABLED` ve frontendu, oba vždy stejně. Pravidla a API popisuje [README modulu `premium`](../apps/backend/src/modules/premium/README.md).

## Lokálně

Zapnuté v `.env.example` obou aplikací (`true`), takže `pnpm dev` ho dá do nově vytvořených `.env`. Existující `apps/backend/.env` a `apps/frontend/.env` si uprav ručně:

```
# apps/backend/.env
PREMIUM_ENABLED=true
# apps/frontend/.env
VITE_PREMIUM_ENABLED=true
```

Po změně jsou potřeba migrace `20261130140000_premium_toppings`, `20261204000000_event_promotions`, `20261206020000_payment_type_subscription_year`, `20261230130000_starter_credits` a `20261231170000_payment_stripe_session` (`pnpm backend prisma:migrations:run`, `pnpm dev` ji pustí sám) a restart obou serverů (Vite čte `VITE_` proměnné při startu).

## Staging

### Testovací platby

Bez testovacího klíče funguje simulace. Backend čte `STRIPE_SECRET_KEY` při startu. Do frontendu ani do sestavení image klíč nepatří. Správce prostředí musí zajistit předání testovacího klíče (`sk_test_…`) běžícímu backendu. Tým nemůže sám měnit proměnné služby v Coolify. Způsob předání klíče z GitHub Secrets a ověření na stagingu proto zbývá domluvit se správcem. Po nastavení zkontrolujte jako přihlášený uživatel `GET /api/payments/gateway` a projděte testovací nákup včetně návratu. Samotná hodnota `stripe` ještě nepotvrzuje funkčnost klíče.

### Zapnutí tarifů

Tarify jsou na stagingu zapnuté od 30. 11. 2026. Proměnné se do obrazů zapékají při buildu v `deploy.yml` (Coolify proměnné týmu měnit nejdou), takže o všem rozhoduje jedna proměnná repozitáře. Zapnutí:

1. GitHub › Settings › Secrets and variables › Actions › Variables › **New repository variable**: `PREMIUM_ENABLED` = `true`.
2. Spustit workflow **Build & Deploy** (Actions › Build & Deploy › Run workflow), nebo počkat na další merge do `main`.

Backend dostane `PREMIUM_ENABLED`, frontend `VITE_PREMIUM_ENABLED` ze stejné proměnné, takže se nerozjedou. Migrace proběhne při startu backendu (`migrate deploy`). Vypnutí: proměnnou smazat nebo dát `false` a nasadit znovu; zaplacené Plus, topování a promování zůstanou v databázi, jen se neuplatní: všichni mají Free, žádná akce není „Topováno“ ani „Promováno“, nic se v seznamech, na úvodní stránce a na mapě nepředřazuje (API vrací `isPromoted: false` a `isRecommended: false`) a plánovač promování nic neposílá. Po zapnutí topování a promování, které ještě neuplynuly, zase platí.

## Demo

- **Simulace v aplikaci bez Stripe.** Projde jen testovací karta `4242 4242 4242 4242`, platnost libovolná budoucí (např. `12/34`), CVC libovolné tři číslice. `4000 0000 0000 0002` banka zamítne. Jiné číslo aplikace odmítne, aby do dema nikdo nezadával svou kartu. Čísla jsou z dokumentace Stripe (https://docs.stripe.com/testing).
- Údaje z karty se nikde neukládají ani nelogují; u platby přes Stripe se v databázi ukládá i identifikátor Checkout Session.
- **Stripe Checkout v testovacím režimu.** S `STRIPE_SECRET_KEY=sk_test_…` v backendu vede „Pořídit Plus“ i „Koupit 1 …“ rovnou na stránku Stripe, bez dalšího kliknutí. Tam projde karta `4242 4242 4242 4242`, zamítnutá je `4000 0000 0000 0002`. Po zaplacení se člověk vrátí na `/zaplaceno`, kde se server zeptá Stripe a teprve potom připíše; adresa sama nic nepřipisuje. Když Stripe ještě nepotvrdil, stránka čeká a sama se ptá znovu. Po koupi Plus je hlavní tlačítko vždy „Podívat se, co s Plus umíš“ (do dokončení stránky HobbyHub Plus v #791 vede na profil) a pod ním „Vrátit se zpátky“ na stránku, kde nákup začal; když ji neznáme, na Akce. Nákup topování nebo promování přidá kredit. Stránka ověří stav akce. Když ho lze využít, nabídne „Topovat akci“ nebo „Promovat akci“ a „Zpět na akci“. Když už je akce zvýrazněná, nabídne jen návrat k ní. Bez konkrétní akce vede na „Moje akce“. Když se `/zaplaceno` otevře znovu později, stránka se serveru zeptá ještě jednou a ukáže dnešní stav: pokud Plus už neplatí nebo žádné topování či promování nezbývá, řekne jen, že platba proběhla, a nabídne cestu zpátky. „Zpět“ na stránce Stripe vrátí tam, kde nákup začal, s hláškou, že se platba nedokončila. Tlačítko Zpět v prohlížeči zrušení neznamená: aplikace nabídne pokračovat v téže platbě nebo ji zkontrolovat a další nezaloží. Peníze se nestrhnou nikdy; ostrý klíč (`sk_live_…`) backend nepoužije a zůstane u simulace.
- **Když Stripe nejede.** Bez klíče, nebo když Stripe při zahájení neodpoví, se tentýž nákup zaplatí simulovanou kartou a skončí stejně na `/zaplaceno`. Jakmile už platba na Stripe běží, simulací ji dokončit nejde.
- Webhook není. Platba se potvrdí při návratu na `/zaplaceno`. Když plátce zavře okno před návratem, při přihlášení se zkontroluje nejnovější čekající platba a až dvě nejdéle neověřené. Starší platby se tak dostanou na řadu i při pozdější návštěvě. Po návratu ze Stripe se tahle kontrola odloží, dokud člověk stránku návratu neopustí. Po potvrzení aplikace zobrazí zprávu, po zrušené platbě až za hláškou o zrušení. Když `/zaplaceno` při výpadku spojení platbu neověří, nabídne zkontrolovat tutéž platbu znovu. Vypršení relace může potvrdit jen Stripe. E-mail „Platba proběhla“ u platby přes Stripe říká, že šlo o testovací režim.
- Zdarma na začátek (#797, potvrzeno 31. 12. 2026): každý účet včetně dříve založených má jednou 3 topování, 1 promování a 3 akce skupiny jen pro členy, i bez Plus a bez platby. Vidí je v Můj profil › Tarif. „Zviditelnit akci“ na vlastní akci ukáže „Na začátek máš 3 topování zdarma“ › Potvrdit. Ve formuláři akce skupiny je u „Kdo akci uvidí“ „Zbývají ti 3 akce jen pro členy zdarma“. Placenou cestu ukáže účet, který je už použil: další topování se koupí, čtvrtá akce jen pro členy chce Plus.
- Průchod: Můj profil › Tarif › Zobrazit tarify › Měsíčně / Ročně › Pořídit Plus › zaplatit → v profilu „Plus do …“ a 3 topování z tarifu navíc k těm zdarma. Ročně (990 Kč, návrh pro PO) prodlouží Plus o 12 kalendářních měsíců, měsíčně (99 Kč) o jeden; volba jde přepnout i na stránce platby.
- Po zaplacení přijde e-mail „Platba proběhla“: co se koupilo, částka a u Plus do kdy platí, s informací o simulaci nebo testovacím režimu Stripe. Lokálně bez `RESEND_API_KEY` a SMTP ho backend jen vypíše do konzole. Opakované potvrzení stejné platby druhý e-mail nepošle a nepovedené odeslání platbu nezruší (jen varování v logu). Na detailu vlastní akce „Zviditelnit akci“ › záložka „Topovat“ › Potvrdit → akce je v seznamu Akce s lokalitou a na úvodní stránce té lokality první se štítkem „Topováno“. Bez topování dialog nabídne Plus nebo jedno topování; po testovací platbě se z „Zaplaceno“ vrátíš k akci. Samotný nákup ještě akci nezvýrazní.
- Promování (#104): na detailu vlastní akce, které by i po schválení všech žádostí chyběli lidé, „Promovat akci“ v tmavé kartě s cenou nebo zůstatkem vedle tlačítka. Když žádosti na minimum stačí, má přednost „Vyřídit žádosti“. Bez karty vede k promování „Zviditelnit akci“ › záložka „Promovat“ › Promovat. Jedno je zdarma na začátek, Plus má 1 promování měsíčně, další jde koupit za 99 Kč. Lidé, kteří mají aktivitu akce v zájmech a domovskou lokalitu do 25 km, ji 3 dny vidí na úvodní stránce své lokality v „Podle tvých zájmů“ (případně „Kousek od tebe“) se štítkem „Promováno“ a dostanou upozornění „Promovaná akce podle tvých zájmů kousek od tebe: …“ (nejvýš 200 nejbližších). E-mail jen se zapnutým „Promované akce v okolí“ v nastavení e-mailů (výchozí vypnutý) a nejvýš jeden za 7 dní. Upozornění a e-maily posílá plánovač hned po promování a pak každých 15 minut.
- Co běží a dokdy: v Moje › Pořádám má karta štítek „Topováno do …“ nebo „Promováno do …“, detail akce řádek „Topování“ a „Promování“ (obojí vidí jen organizátor) a přehled „Topované a promované akce“ i s tím, co už skončilo: u každé akce je, kolik lidí se od zapnutí přihlásilo, a akce, které lidé pořád chybí, má „Zviditelnit akci“. Přehled je hotová komponenta pro stránku HobbyHub Plus (otevírá se z nabídky pod avatarem vedle Nastavení, není to záložka v Můj profil); stránku přidá #791.
