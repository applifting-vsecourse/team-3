# Datový model HobbyHub (MVP)

Datový model pro celé MVP, tedy user stories US-01 až US-19 a úkoly v [BACKLOG.md](../BACKLOG.md). Zdrojem pravdy je [`apps/backend/prisma/schema.prisma`](../apps/backend/prisma/schema.prisma). Tento dokument ho jen přehledně ukazuje, při změně schématu ho aktualizuj.

Schéma vzniklo v rámci #47 (testovací data), protože bez něj nešla data nahrát do databáze. Obsahuje i modely pro úkoly po sprintu 2, aby se tabulky nemusely přidávat po kouscích a aby bylo vidět, jak spolu souvisí. Úkoly, které model zavádějí (B-002, B-020, …), schéma jen „předplní“. Jejich API, logika a testy zůstávají na nich.

## Přehled tabulek

| Model               | Tabulka              | K čemu je                                                                                                                                       | Úkol                | Sprint 2 |
| ------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | -------- |
| `User`              | `user`               | Účet (BetterAuth) a profil: bio, domovská lokalita, viditelnost údajů, souhlasy, blokace                                                        | B-003, B-013, B-014 | ano      |
| `UserInterest`      | `user_interest`      | Zájmy v profilu, vazba M:N uživatel × aktivita                                                                                                  | B-003               | ano      |
| `ActivityCategory`  | `activity_category`  | Kategorie aktivit (první úroveň)                                                                                                                | B-002               | ano      |
| `Activity`          | `activity`           | Aktivita (druhá úroveň) s klíčovými slovy pro hledání                                                                                           | B-002               | ano      |
| `Locality`          | `locality`           | Město nebo městská část se souřadnicemi středu                                                                                                  | B-002               | ano      |
| `Event`             | `event`              | Akce jednotlivce i skupiny                                                                                                                      | B-020               | ano      |
| `UploadedImage`     | `uploaded_image`     | Obrázek akce, fotka skupiny nebo profilová fotka (#64) nahraná jako soubor (v databázi, viz [Obrázky akcí a skupin](#obrázky-akcí-a-skupin-77)) | #77                 | ne       |
| `Participation`     | `participation`      | Přihláška na akci a její stav, docházka                                                                                                         | B-030, B-072        | ano      |
| `Group`             | `group`              | Skupina (veřejná / neveřejná, aktivní / deaktivovaná)                                                                                           | B-050               | ano      |
| `GroupMember`       | `group_member`       | Členství a role ve skupině                                                                                                                      | B-050               | ano      |
| `EventMessage`      | `event_message`      | Zpráva organizátora účastníkům (limit 10 za den)                                                                                                | B-042               | ne       |
| `GroupAnnouncement` | `group_announcement` | Oznámení správce členům skupiny (limit 10 za den na skupinu)                                                                                    | #194                | ne       |
| `GroupInvite`       | `group_invite`       | Odkaz s pozvánkou do skupiny bez schvalování: platnost, limit počtu lidí, kdo ho vytvořil (viz [Pozvánky do skupiny](#pozvánky-do-skupiny-352)) | B-095, #352         | ne       |
| `GroupEmailInvite`  | `group_email_invite` | Osobní pozvánka e-mailem: jedna adresa, jednou, 14 dní (viz [Pozvánky do skupiny](#pozvánky-do-skupiny-352))                                    | B-095, #352         | ne       |
| `Friendship`        | `friendship`         | Přátelství: jedna žádost na dvojici lidí a její stav (viz [Přátelé](#přátelé-307))                                                              | B-017, #307         | ne       |
| `PartnerSkip`       | `partner_skip`       | „Teď ne“ v Najdi parťáka: koho jsem přeskočil (viz [Najdi parťáka](#najdi-parťáka-84))                                                          | #84                 | ne       |
| `FriendRequestLog`  | `friend_request_log` | Kdy kdo poslal žádost o přátelství a jestli z balíčku (`fromDeck`), pro denní limity (viz [Najdi parťáka](#najdi-parťáka-84))                   | #84                 | ne       |
| `Notification`      | `notification`       | Upozornění v centru (zvonek), nepřečtené mají `readAt` prázdné (viz [Upozornění](#upozornění-86))                                               | B-044, #86          | ne       |
| `NotificationLog`   | `notification_log`   | Záznam o odeslaném plánovaném e-mailu, aby nepřišel dvakrát                                                                                     | B-043               | ne       |
| `Rating`            | `rating`             | Hodnocení akce a organizátora od účastníka                                                                                                      | B-060               | ne       |
| `ParticipantRating` | `participant_rating` | Hodnocení účastníka organizátorem akce                                                                                                          | B-060, #180         | ne       |
| `Report`            | `report`             | Nahlášení uživatele, akce, skupiny nebo hodnocení                                                                                               | B-061               | ne       |
| `ModerationAction`  | `moderation_action`  | Zásah superadmina a jeho vrácení                                                                                                                | B-063               | ne       |
| `Payment`           | `payment`            | Simulovaná platba kartou: měsíc nebo rok tarifu Plus, jedno topování nebo jedno promování (#354, #104)                                          | B-070, #354         | ne       |
| `Subscription`      | `subscription`       | Tarif Plus: do kdy je zaplacený (`validUntil`, #354)                                                                                            | B-071, #354         | ne       |
| `Topping`           | `topping`            | Jedno použité topování akce: z tarifu Plus (3 za měsíc), nebo dokoupené (enum `topping_source`, #69)                                            | B-073, #69          | ne       |
| `EventPromotion`    | `event_promotion`    | Jedna propagace akce lidem se stejným zájmem v okolí: z tarifu Plus (1 za měsíc), nebo dokoupená; `notifiedAt`/`emailedAt` pro plánovač (#104)  | B-074, #104         | ne       |
| `SeedState`         | `seed_state`         | Verze testovacích dat v databázi, podle ní seed pozná, že má data vyměnit                                                                       | #181                | –        |

Tabulky `session`, `account` a `verification` spravuje BetterAuth (přihlášení, ověření e-mailu, obnova hesla).

## Uživatelé a číselníky

```mermaid
erDiagram
    User ||--o{ UserInterest : "má zájmy"
    Activity ||--o{ UserInterest : "zájem o"
    ActivityCategory ||--o{ Activity : "obsahuje"
    Locality |o--o{ Locality : "městská část"
    Locality |o--o{ User : "domovská lokalita"

    User {
        string id PK
        string name "celé jméno, vidí jen blízcí (#346)"
        string firstName "jméno (#346)"
        string lastName "příjmení, může být prázdné (#346)"
        string nickname "přezdívka, vidí všichni, neunikátní (#346)"
        string email UK
        boolean emailVerified
        string image "fotka (URL)"
        user_role role "user / admin = superadmin"
        string username UK
        string bio "max 500 znaků"
        string homeLocalityId FK
        string photoImageKey FK "nahraná fotka (#64)"
        profile_visibility photoVisibility
        profile_visibility bioVisibility
        profile_visibility pastEventsVisibility
        boolean partnerDiscoverable "Najdi parťáka (#84), výchozí true (#555)"
        datetime partnersVisitedAt "poslední návštěva /partaci (#474)"
        datetime partnersHomeHiddenUntil "Skrýt Parťáky v okolí do (#474)"
        string homeLocalityChangeDay "den poslední změny domova (#84)"
        int homeLocalityChangeCount "změny domova ten den, nejvýš 3"
        datetime ageConfirmedAt
        datetime termsAcceptedAt
        datetime blockedAt
        string blockedReason
        datetime deletedAt
    }
    UserInterest {
        string userId PK, FK
        string activityId PK, FK
    }
    ActivityCategory {
        string id PK
        string slug UK
        string name
        string icon "varianta Activity tile ve Figmě"
        int sortOrder
    }
    Activity {
        string id PK
        string slug UK
        string name
        string categoryId FK
        int sortOrder
        string_array keywords "synonyma pro hledání"
    }
    Locality {
        string id PK
        string name
        string parentId FK "město u městské části"
        float lat
        float lng
    }
```

### Přezdívka a celé jméno (#346)

`User.name` je celé jméno, které drží BetterAuth; poskládá se z `firstName` a `lastName` (příjmení může být prázdné, třeba u účtu z Googlu bez příjmení). `nickname` (2–30 znaků, nemusí být unikátní) vidí všichni, celé jméno jen blízcí: člověk sám, jeho přátelé, organizátor akce, na kterou se kdy přihlásil (přihláška v jakémkoli stavu, i po odhlášení a po skončení akce), a správce skupiny, kde je členem nebo o členství žádá. Rozhoduje to backend v modulu [`person`](../apps/backend/src/modules/person/README.md), ostatním API celé jméno nevrací. Stávající účty dostaly migrací jako jméno první slovo `name`, zbytek jako příjmení a přezdívku „jméno a iniciála příjmení“ („Petra N.“), účty smazané už před ní stejné hodnoty jako po smazání („Smazaný uživatel“, bez příjmení); testovací data stejně. Registrace e-mailem posílá všechna tři pole, účet z Googlu má přezdívku podle křestního jména a jde ji změnit v profilu.

### Přátelé (#307)

`Friendship` drží jednu žádost na dvojici lidí, bez ohledu na to, kdo žádal: `requesterId`, `addresseeId`, `status` (`pending` / `accepted` / `rejected`), `acceptedAt`. Dvojici hlídá databáze: `pairKey` jsou obě ID seřazená a spojená dvojtečkou, s unikátním indexem (spolehlivější než unikátní index nad `LEAST`/`GREATEST`, který Prisma ve schématu neumí zapsat). `rejected` je tiché odmítnutí: odesílatel dál vidí odeslanou žádost a může ji zrušit, pak jde poslat znovu. Účet se maže jen nastavením `deletedAt`, takže záznam zůstane; smazané a zablokované účty se v seznamech přátel nezobrazují (kaskáda `onDelete: Cascade` platí jen pro skutečné smazání řádku). Pravidla a API v [`modules/friendship/README.md`](../apps/backend/src/modules/friendship/README.md).

### Najdi parťáka (#84)

`PartnerSkip` je jedno „Teď ne“: `skipperId` přeskočil `skippedId`, jeden řádek na směr dvojice (unikátní `(skipperId, skippedId)`), `createdAt` je poslední přeskočení. Člověk se mi 90 dní neukáže, na žádném zařízení; „Vrátit“ řádek smaže. Druhý se o přeskočení nikdy nedozví. „Přidat“ je žádost o přátelství (`Friendship`), vlastní tabulku nemá. `User.partnerDiscoverable` („Ukazovat mě v Najdi parťáka“, výchozí `true` pro nové účty od #555, stávající si nechaly svou hodnotu; zapne ho i tlačítko „Ukázat mě“) vypne, že se nabízím ostatním, a zároveň tím sám nikoho nevidím. `homeLocalityChangeDay` a `homeLocalityChangeCount` omezují změnu domovské lokality na tři za pražský den, aby se z pásem vzdálenosti nedala přesouváním domova dopočítat poloha. `partnersVisitedAt` a `partnersHomeHiddenUntil` jsou frekvenční strop bloku „Parťáci v okolí“ na úvodní stránce (#474): po návštěvě `/partaci` se 7 dní neukáže, po „Skrýt“ 30 dní. Je na serveru, takže platí na všech zařízeních. Denní limit nových žádostí o přátelství (ochrana proti spamu: 20, s tarifem Plus 50, #473) je v modulu friendship a počítá se z `FriendRequestLog` (jen kdo a kdy odeslal a `fromDeck`), protože zrušená žádost smaže řádek `Friendship` i své upozornění. Se zapnutými tarify přidá Free z balíčku Najdi parťáka jen 3 lidi denně (#354): `fromDeck` označí žádost poslanou z balíčku a do téhle kvóty se počítají jen takové, žádost z profilu nebo pozvánky ne. Plus kvótu nemá, jen limit proti spamu. Pravidla a API v [`modules/partner/README.md`](../apps/backend/src/modules/partner/README.md).

### Upozornění (#86)

`Notification` je jedno upozornění v centru pro jednoho příjemce (`userId`): `type` (`notification_type`, druhy v [`navrh-upozorneni.md`](navrh-upozorneni.md)), `text` (hotová krátká zpráva uložená při vzniku, pozdější přejmenování akce ji nemění), `targetType` (`event` / `group` / `user`) a `targetId` bez cizího klíče jako u `Report` (existenci cíle ověří detail při prokliku), `createdAt` a `readAt`: nepřečtené = `null`. Indexy `(userId, createdAt)` pro seznam a `(userId, readAt)` pro počet nepřečtených. Vzniká ze stejné události jako e-mail (#177), pravidla a API v [`modules/notification/README.md`](../apps/backend/src/modules/notification/README.md).

## Akce a skupiny

```mermaid
erDiagram
    User ||--o{ Event : "pořádá"
    Group |o--o{ Event : "akce skupiny (B-055)"
    Activity ||--o{ Event : "aktivita"
    Locality ||--o{ Event : "lokalita"
    Event ||--o{ Participation : "přihlášky"
    User ||--o{ Participation : "přihlásil se"
    Activity ||--o{ Group : "aktivita"
    Locality ||--o{ Group : "lokalita"
    Group ||--o{ GroupMember : "členové"
    User ||--o{ GroupMember : "je členem"
    Event ||--o{ EventMessage : "zprávy"
    User ||--o{ EventMessage : "poslal"
    Group ||--o{ GroupAnnouncement : "oznámení"
    User ||--o{ GroupAnnouncement : "poslal"
    Group ||--o{ GroupInvite : "odkazy s pozvánkou (#352)"
    User |o--o{ GroupInvite : "vytvořil"
    Group ||--o{ GroupEmailInvite : "pozvánky e-mailem (#352)"
    Event |o--o{ NotificationLog : "e-maily"
    UploadedImage |o--o| Event : "obrázek (#77)"
    UploadedImage |o--o| Group : "fotka (#77)"
    UploadedImage |o--o| User : "profilová fotka (#64)"
    User |o--o{ NotificationLog : "příjemce"

    Event {
        string id PK
        string title
        string description
        string activityId FK
        datetime startsAt
        datetime endsAt
        float lat
        float lng
        string address "adresa místa (Q14)"
        string localityId FK "lokalita (Q14)"
        int minParticipants
        int maxParticipants "null = bez omezení (PO 26. 11.)"
        int priceCzk "Kč na osobu, 0 = zdarma, null = neuvedeno (sloupec price)"
        event_level level "all / beginner / intermediate / advanced"
        string whatToBring "co s sebou, max 200 znaků (sloupec equipment)"
        approval_mode approvalMode "open / approval"
        boolean emailOnJoin "e-mail organizátorovi ke každé přihlášce (#86)"
        event_visibility visibility "public / private / members"
        string organizerUserId FK
        string groupId FK
        event_status status "published / cancelled / hidden / deleted"
        string cancelReason
        datetime cancelledAt
        datetime pastNotifiedAt "lidem z minula jen jednou"
        datetime promotedUntil "topování do, nejvýš 3 dny"
        string imageKey FK "vlastní obrázek (#77)"
    }
    UploadedImage {
        string key PK "náhodné UUID, součást adresy"
        string contentType "image/jpeg / png / webp"
        bytes data "nejvýš 5 MB"
        int size
    }
    Participation {
        string id PK
        string eventId FK
        string userId FK
        participation_status status "pending / approved / rejected / withdrawn / removed"
        string message
        datetime approvedAt
        datetime attendedAt "docházka"
    }
    Group {
        string id PK
        string name
        string description
        string imageKey FK "vlastní fotka (#77)"
        string activityId FK
        string localityId FK
        group_type type "public / closed"
        group_status status "active / inactive / hidden (superadmin, #71)"
        datetime deactivatedAt
        boolean recruitingPaused "nenabírá nové členy (#606)"
    }
    GroupMember {
        string id PK
        string groupId FK
        string userId FK
        group_member_role role "admin / member"
        group_member_status status "pending / active / blocked"
        string message
        group_invite_kind joinedVia "link / email / null (#352)"
    }
    EventMessage {
        string id PK
        string eventId FK
        string senderId FK
        string subject
        string body
    }
    GroupAnnouncement {
        string id PK
        string groupId FK
        string senderId FK
        string subject
        string body
        datetime createdAt
    }
    GroupInvite {
        string id PK
        string groupId FK
        string code UK "16 B z CSPRNG, base64url"
        datetime expiresAt "1 h až 14 dní"
        int maxUses "1–50"
        int useCount
        string createdById FK "null po smazání účtu"
    }
    GroupEmailInvite {
        string id PK
        string groupId FK
        string code UK
        string email "jen dokud čeká, pak null"
        datetime expiresAt "14 dní"
        datetime usedAt
        datetime revokedAt
    }
    NotificationLog {
        string id PK
        string key UK "např. event-reminder:eventId:userId"
        string type
        string eventId FK
        string userId FK
        datetime sentAt
    }
```

### Pozvánky do skupiny (#352)

Kdo přijde přes pozvánku od správce, je po přihlášení rovnou aktivním členem, i neveřejné skupiny (PO 16. 11.). Oba druhy vedou na `/pozvanka-do-skupiny/:kód`.

- **`GroupInvite` – odkaz do chatu.** Skupina může mít víc odkazů vedle sebe (nejvýš 20 aktivních), každý s autorem (`createdById`, při smazání účtu `SET NULL`). Správce zadá platnost (1 hodina až 14 dní) a počet lidí (1–50); `useCount` se zvyšuje v téže transakci jako vznik členství podmíněným `UPDATE … WHERE "useCount" < "maxUses"`, takže limit nepřeleze ani souběh. Odkaz funguje, jen dokud je jeho autor aktivním správcem skupiny (review #631). „Zneplatnit“ řádek smaže, prošlé a vyčerpané se mažou při vytvoření dalšího.
- **`GroupEmailInvite` – osobní pozvánka.** Vlastní kód, platí 14 dní, jde použít jednou a jen s účtem na tutéž adresu (`email` malými písmeny). Adresu držíme, jen dokud pozvánka čeká: při použití nebo zrušení se vymaže hned, po vypršení ji smaže hodinová úloha (`GroupInviteService.forgetExpiredEmails`); řádek bez adresy zůstává kvůli limitu 20 pozvánek za 24 hodin na skupinu. `createdById` je odesílatel (při smazání účtu `SET NULL`): jeden člověk pošle nejvýš 30 pozvánek za 24 hodin napříč všemi skupinami (QA-A024). Nová pozvánka na stejnou adresu tu předchozí zruší.
- **`GroupMember.joinedVia`** (enum `group_invite_kind`: `link` / `email`) říká, přes jakou pozvánku se člen přidal; správa to ukazuje u aktivních členů. Kdo se přidal sám nebo ho schválil správce, má `null`.

### Obrázky akcí a skupin (#77)

Organizátor k akci nahraje vlastní plakát nebo fotku a správce skupiny fotku skupiny, obojí jako soubor (PO 10. 11., Q3; skupina přidaná do #77 18. 11.). Bez nich se dál ukazuje fotka aktivity z knihovny ve frontendu. Dřívější `Group.imageUrl` (URL zadaná uživatelem) se nikde nepoužíval a migrace ho nahradila `Group.imageKey`.

- **Kde se soubory ukládají: v Postgresu**, tabulka `uploaded_image` (`bytea`), `Event.imageKey` a `Group.imageKey` na ni odkazují. Staging (Coolify) při každém nasazení vytvoří kontejner backendu znovu a tým nemá přístup k jeho nastavení, takže trvalý disk (volume) pro soubory přidat nejde; soubor zapsaný do kontejneru by po restartu zmizel. Databáze trvalý volume má (`db-data`), obrázky v ní tedy přežijí restart i nasazení a jsou ve stejné záloze jako akce. Externí úložiště (S3 a podobně) by potřebovalo další službu a klíče. Při limitu 5 MB a počtu akcí a skupin v MVP je to v pořádku; kdyby databáze rostla, úložiště jde vyměnit jen v [`shared/image/image-records.ts`](../apps/backend/src/shared/image/image-records.ts) (zápis, kopie a mazání) a [`modules/image/repositories/image.repository.ts`](../apps/backend/src/modules/image/repositories/image.repository.ts) (čtení), API zůstane.
- **Formáty a velikost:** nahrát jde JPEG, PNG nebo WebP, nejvýš 5 MB. Backend pozná formát podle prvních bajtů souboru, ne podle přípony ani typu z prohlížeče (SVG nebo HTML přejmenované na `.jpg` neprojde), čistá funkce `checkImageFile` v [`shared/image/uploaded-image.ts`](../apps/backend/src/shared/image/uploaded-image.ts). Oba limity hlídá i `CHECK` v databázi. Formulář soubor zkontroluje už při výběru a řekne česky proč.
- **API:** `PUT /api/events/:id/image` a `PUT /api/groups/:id/image` (multipart, pole `image`) nahrají nebo vymění, `DELETE` na stejné adrese odebere. U akce smí jen ten, kdo smí akci upravit (organizátor, u akce skupiny její správci), a jen do začátku akce, ne u zrušené; u skupiny jen její správce a jen u aktivní skupiny. Obrázek je na `GET /api/images/:imageKey`, veřejně jako karta akce nebo skupiny. Klíč je náhodné UUID a při každém nahrání nový, proto se odpověď cachuje rok; výměna nebo odebrání starý řádek smaže.
- **Zmenšení:** nahraný soubor se neukládá, jak přišel: backend ho přes `sharp` převede na WebP široký nejvýš 1600 px a k tomu malou variantu širokou nejvýš 480 px pro karty (`resizeImage` v [`shared/image/resize-image.ts`](../apps/backend/src/shared/image/resize-image.ts)). Zmenšuje se podle šířky, protože ji frontend v `srcSet` hlásí prohlížeči (`480w`, `1600w`) a plakát bývá na výšku; pruh vyšší než 3 : 1 se zkrátí i na výšku. Originál se dekóduje jednou, malá varianta vzniká z velké. Metadata fotoaparátu včetně GPS se zahodí. Obrázek s víc než 40 megapixely se odmítne dřív, než se dekóduje, a zmenšený obrázek nad 5 MB (šum se skoro nezkomprimuje) se odmítne česky, aby nenarazil na `CHECK` v databázi. Karty si přes `srcSet` berou malou variantu (`GET /api/images/:key/small`), detail velkou. `sharp` má binárku pro Alpine jako volitelnou závislost, proto `Dockerfile.deploy` instaluje produkční závislosti bez `--no-optional`.
- **Akce jen pro členy:** kdo zná klíč, obrázek otevře. Klíč dostane jen ten, komu API akci ukáže, a uhodnout nejde. Fotka neveřejné skupiny je veřejná stejně jako její karta v seznamu.

## Důvěra, administrace a monetizace

```mermaid
erDiagram
    Event ||--o{ Rating : "hodnocení"
    User ||--o{ Rating : "hodnotí"
    Event ||--o{ ParticipantRating : "hodnocení účastníků"
    Participation ||--o| ParticipantRating : "hodnocení účastníka"
    User ||--o{ Report : "nahlásil"
    User |o--o{ Report : "vyřídil"
    User ||--o{ ModerationAction : "provedl"
    User |o--o{ ModerationAction : "vrátil"
    User ||--o{ Payment : "platí"
    User |o--o{ Payment : "potvrdil"
    Event |o--o{ Payment : "topování"
    User ||--o| Subscription : "tarif Plus"
    User ||--o{ Topping : "topuje"
    Event ||--o{ Topping : "topování"
    User ||--o{ EventPromotion : "propaguje"
    Event ||--o{ EventPromotion : "propagace"

    Rating {
        string id PK
        string eventId FK
        string userId FK
        int eventStars "1–5, CHECK v databázi"
        int organizerStars "1–5, CHECK v databázi"
        string comment "nepovinný, max. 500 znaků"
        datetime deletedAt "smazáno superadminem"
    }
    ParticipantRating {
        string id PK
        string eventId FK
        string participantId FK "s eventId cizí klíč na účast"
        int stars "1–5, CHECK v databázi"
        string comment "nepovinný, na veřejném profilu"
        datetime deletedAt "smazáno superadminem"
    }
    Report {
        string id PK
        report_target_type targetType "user / event / group / rating / participant_rating"
        string targetId "bez cizího klíče"
        report_reason reason "spam / fraud / inappropriate / dangerous / other"
        string comment "nepovinná poznámka, max. 500 znaků"
        json targetSnapshot "hodnocení při nahlášení (#67)"
        string reporterId FK
        report_status status "open / rejected / resolved"
        string resolvedById FK
        datetime resolvedAt
    }
    ModerationAction {
        string id PK
        moderation_action_type type "block_user / hide_event / hide_group / delete_event / delete_rating / dismiss_reports"
        report_target_type targetType
        string targetId
        string reason "u dismiss_reports nepovinný (prázdný)"
        moderation_reason_kind reasonKind "jen block_user: spam / dangerous / repeated / other"
        string parentId FK "deaktivace akce patřící k blokaci (Jen deaktivovat)"
        int reportCount "kolik otevřených nahlášení zásah vyřídil"
        string adminId FK
        datetime revertedAt
        string revertedById FK
    }
    Payment {
        string id PK
        string userId FK
        payment_type type "subscription / subscription_year / promotion (topování) / event_promotion (#104)"
        string eventId FK "jen u topování a propagace"
        int amount "Kč"
        payment_status status "pending / confirmed, rejected se nepoužívá"
        string confirmedById FK "z návrhu B-070, simulace ho nevyplňuje"
        datetime confirmedAt
    }
    Subscription {
        string id PK
        string userId FK, UK
        datetime validUntil "do kdy je Plus zaplacený"
    }
    Topping {
        string id PK
        string userId FK
        string eventId FK
        topping_source source "plan / purchased"
        string period "YYYY-MM pražského měsíce, jen u plan"
        datetime startsAt
        datetime endsAt "nejvýš 3 dny, nejdéle do začátku akce"
        datetime refundedAt "vráceno při zrušení akce"
    }
    EventPromotion {
        string id PK
        string userId FK
        string eventId FK
        topping_source source "plan / purchased"
        string period "YYYY-MM pražského měsíce, jen u plan"
        datetime startsAt
        datetime endsAt "nejvýš 3 dny, nejdéle do začátku akce"
        datetime refundedAt "vráceno při zrušení akce"
        datetime notifiedAt "kdy plánovač zapsal upozornění (jednou)"
        datetime emailedAt "kdy plánovač dokončil e-maily"
    }
```

Všechny tabulky kromě `user_interest` a číselníků mají navíc `createdAt` a většina i `updatedAt`. V diagramech je pro přehlednost vynechávám.

## Návrh pro sprint 4 (zatím není ve schématu)

Podle planningu sprintu 4 (`docs/zapis-planning-sprint4.md`). Jen návrh týmu, tvar doladí issues a refinement 16. 11.; do schématu přijde s migrací v daném issue.

| Co                       | Návrh                                                                                                                                                                                                              | Úkol        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| Onboarding               | `User` dostane `onboardingCompletedAt` (datetime): `null` = průvodce `/vitej` se ještě má nabídnout. Nastaví se po dokončení i po „Teď ne“, aby se průvodce znovu nenabízel ani na jiném zařízení                  | B-013, #296 |
| Úprava akce superadminem | Rozhodnuto v #308: do `ModerationAction` se zapisuje jen deaktivace (`hide_event`, obnovení vyplní `revertedAt`), úprava zatím ne, enum se nemění. Superadmin upravuje akci jako organizátor, se stejnými pravidly | B-063, #308 |
| Lokalita a adresa        | Zůstávají dvě nezávislé hodnoty: `localityId` (číselník, filtr a výpis) a `address` (text) s `lat` / `lng`. Formulář lokalitu odvodí z místa a jde upravit ručně (PR #295); co která znamená, rozhodne PO (Q14)    | B-022, #303 |

## Pravidla, která hlídá aplikace, ne databáze

Databáze vynucuje cizí klíče, unikátnost a enumy, k tomu `CHECK` na hvězdičky 1–5 v `participant_rating` a v `rating` (review #313; Prisma ho ve schématu neumí zapsat, je jen v migraci). Tato pravidla musí hlídat backend a pokrýt je testy:

- **Kapacita (B-020, B-030):** `approvedCount` jsou schválené účasti; `missingToMin`, `freeSpots`, `isFull` se počítají ze schválených účastí a z lidí mimo aplikaci (`offAppCount`, #556, sdílené `takenPlaces` v `capacity.ts`). Schválení + mimo aplikaci nikdy nepřesáhnou `maxParticipants` (kontrola při uložení akce i při přihlášce pod zámkem akce); `offAppCount ≥ 0` hlídá i `CHECK` v migraci. Organizátor do kapacity patří, jen když je sám přihlášený (Q12). Kontrola kapacity a zápis účasti v jedné transakci (B-031).
- **Jedna přihláška na akci a jedno členství ve skupině:** v databázi unikátní dvojice `eventId + userId` a `groupId + userId`. Opakovaná žádost proto mění stav existujícího záznamu, nevytváří nový.
- **Hodnocení akce a organizátora (`Rating`) 1–5 hvězd** a jen po skončení akce, kde byl uživatel schválený, ne organizátor (ten, kdo akci založil; ostatní správci skupiny hodnotí akci skupiny jako každý účastník, #313) a ne u zrušené akce ani u akce, která nedosáhla minima (nekonala se, `EVENT_NOT_HELD`, #314); do 14 kalendářních dní od konce akce v pražském čase, do té doby jde změnit (B-060, #66, review #313). Členství ve skupině akce už podmínkou není. Hodnocení smazané superadminem jde jen vrátit, ne dát znovu. Čistá funkce `decideEventRating` v [`modules/rating/domain/event-rating.ts`](../apps/backend/src/modules/rating/domain/event-rating.ts).
- **Hodnocení účastníka (`ParticipantRating`, #180):** jen organizátor akce, jen `approved` účastníka, jen po skončení akce (`endsAt`, když chybí, `startsAt`) a do 14 kalendářních dní od něj v pražském čase (#66, review #313), ne zrušené, ne akce pod minimem (`EVENT_NOT_HELD`, #314) a ne sám sebe; hodnocení smazané superadminem jde jen vrátit, ne dát znovu (#66). Čistá funkce `decideParticipantRating` v [`modules/rating/domain/participant-rating.ts`](../apps/backend/src/modules/rating/domain/participant-rating.ts). Jedno na účastníka a akci a hvězdičky 1–5 hlídá databáze. Nepovinný komentář (PO 4. 11.) je na veřejném profilu hodnoceného, proto jde nahlásit (`participant_rating` v `report_target_type`); max. `RATING_COMMENT_MAX_LENGTH` (500) znaků, stejně jako u `Rating`, hlídá aplikace (#66) i databáze (`VarChar(500)` v obou tabulkách, review #313).
- **Průměrné hodnocení v profilu (#178, #179):** jako organizátor z `Rating.organizerStars`, jako účastník z `ParticipantRating.stars`; zaokrouhlené na jedno desetinné místo, vždy s počtem, bez hodnocení `null`. Smazaná hodnocení se nepočítají, akce skupin se osobě jako organizátorovi nepočítají. Čisté funkce v [`modules/rating/domain/rating-summary.ts`](../apps/backend/src/modules/rating/domain/rating-summary.ts).
- **Poslední správce skupiny** se nemůže vzdát role ani odejít (B-054). Kdo chce skupinu zachovat, předá správcovství aktivnímu členovi (`POST /api/groups/:id/members/:userId/admin`, #466): člen se stane správcem a předávající členem v jedné transakci pod zámkem skupiny, pak může odejít.
- **Pozvánky do skupiny (#352):** kód, který nikam nevede (neznámý, vyměněný, zneplatněný, prošlý, vyčerpaný, odkaz bývalého správce, deaktivovaná skupina), je vždy stejné `404 GROUP_INVITE_NOT_FOUND`. Zablokovaný se přes pozvánku nepřidá (`MEMBER_BLOCKED`), osobní pozvánka z jiného účtu `403 GROUP_INVITE_OTHER_EMAIL`, čekající žádost se přijetím schválí, člen zůstává beze změny a místo se mu nebere. Pozvánka platí i při pozastaveném náboru (tým 5. 12.). Čisté funkce v [`modules/group/domain/invite.ts`](../apps/backend/src/modules/group/domain/invite.ts).
- **Pozastavený nábor (#606):** `Group.recruitingPaused` (výchozí `false`) přepíná kterýkoli správce aktivní skupiny (`PATCH /api/groups/:id`, v UI „Nenabíráme nové členy“ ve správě). Skupina pak není v katalogu `/skupiny` ani v doporučeních na úvodní stránce a nikdo nový se nepřidá ani nepožádá (`409 GROUP_NOT_RECRUITING`). Čekající žádosti zůstávají a správci je dál vyřizují, pro členy se nic nemění. Nová akce skupiny má ve formuláři předvybrané „Jen pro členy“ (předpoklad týmu), správce to může změnit.
- **Odebrání a blokace člena (#63):** kterýkoli správce aktivní skupiny odebere aktivního člena (`POST /api/groups/:id/members/:userId/remove`, řádek se smaže jako při odchodu, přijde o místa na nadcházejících akcích jen pro členy) nebo zablokuje aktivního člena či žadatele (`…/block`, `status = blocked`, přijde o místa na všech nadcházejících akcích skupiny). Správce ani sebe ne (B-054). Zablokovaný se nemůže znovu přidat ani požádat (`MEMBER_BLOCKED`) a přihlášený nevidí žádnou akci skupiny, ani veřejnou: chybí ve všech seznamech (`notBlockedInGroupWhere` v [`modules/event/repositories/blocked-group-where.ts`](../apps/backend/src/modules/event/repositories/blocked-group-where.ts)) a detail je 404; na cizím profilu se mu nevypíšou v navštívených akcích ani u hodnocení od organizátorů (průměry je počítají dál). Hodnotit je nemůže a výzvu k hodnocení nedostane. `…/unblock` řádek smaže. Čisté funkce `decideRemoval`, `decideBlock`, `decideUnblock` v [`modules/group/domain/membership.ts`](../apps/backend/src/modules/group/domain/membership.ts).
- **Přátelé (#307):** ne sám sobě, ne zablokovanému ani smazanému účtu; vzájemná žádost je přijetí; odmítnout jde jen žádost, která čeká na mě, zrušit jen vlastní žádost (i odmítnutou) nebo přátelství. Čisté funkce v [`modules/friendship/domain/friendship.ts`](../apps/backend/src/modules/friendship/domain/friendship.ts). Jednu dvojici hlídá databáze (`pairKey`).
- **Akce se fyzicky nemaže** (Q11): zrušení = `status = cancelled` (e-mail účastníkům, nejde vrátit), zásah superadmina = `hidden` (deaktivace, jde vrátit) / `deleted`. Skupina se jen deaktivuje (B-051).
- **Nahlášení** odkazuje na cíl přes `targetType` + `targetId` bez cizího klíče, existenci cíle ověřuje backend. Od #542 jde nahlásit akci a uživatele, od #67 i skupinu a hodnocení, i bez komentáře (`rating`, `participant_rating`; kdo co smí, je v [`modules/report/README.md`](../apps/backend/src/modules/report/README.md)); dialog nabízí `spam` (Spam nebo podvod), `inappropriate`, `dangerous` (Nebezpečné chování) a `other`, `fraud` zůstává z původního modelu a dialog ho neposílá. Jednu otevřenou nahlášku od jednoho člověka na jeden cíl hlídá služba pod zámkem řádku nahlašujícího, s indexem `(reporterId, targetType, targetId)`; další indexy `(targetType, targetId)` a `(status)` pro frontu. Poznámka `comment` max. 500 znaků hlídá aplikace i databáze (`VarChar(500)`, review #545). U hodnocení `targetSnapshot` (JSON) drží hvězdičky a komentář z okamžiku nahlášení, protože autor je může 14 dní měnit; po zrušení účtu autora se vymaže (#67).

## Rozhodnutí nad rámec popisu v backlogu

Backlog popisuje modely v bodech. Tyto věci v něm výslovně nejsou a schéma je doplňuje:

| Co                                                                                                                                        | Proč                                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Participation.approvedAt`                                                                                                                | Design D-03 řadí účastníky „podle data schválení“, `updatedAt` se mění i při jiných změnách                                                                                                                                          |
| `photoVisibility`, `bioVisibility`, `pastEventsVisibility`                                                                                | B-014 je chce, v seznamu polí B-003 chybí. Hodnoty `everyone` / `friends` (přátelé a organizátoři mých akcí, #64) / `organizers` / `nobody`. Nahraná fotka je `photoImageKey` → `uploaded_image` (#64), `image` je URL od BetterAuth |
| `UserInterest` jako vlastní tabulka                                                                                                       | B-003 chce M:N vazbu; vlastní tabulka má čitelný název a jde do ní přidat sloupec                                                                                                                                                    |
| `EventMessage`                                                                                                                            | B-042 omezuje počet zpráv na 10 za den, bez záznamu o odeslání to nejde spočítat                                                                                                                                                     |
| `NotificationLog`                                                                                                                         | B-043 chce „záznam o odeslání, aby po restartu nepřišel e-mail dvakrát“                                                                                                                                                              |
| `Rating.deletedAt`, `ParticipantRating.deletedAt`, `ModerationAction.revertedAt`                                                          | B-063: smazání hodnocení musí jít vrátit, proto se hodnocení jen označí                                                                                                                                                              |
| `ParticipantRating` jako vlastní tabulka se složeným cizím klíčem `(eventId, participantId)` na účast                                     | Stejný tvar jako `Rating`, přihlašování (`participation`) se nemění; databáze zaručí, že hodnocený byl na akci přihlášený. Bez `raterId`: hodnotí jen organizátor akce (#180)                                                        |
| `CHECK` na `participant_rating.stars` a `rating.eventStars` / `rating.organizerStars`                                                     | Hvězdičky hlídá i databáze, u obou hodnocení stejně (`Rating` od review #313)                                                                                                                                                        |
| `Report.resolvedById`, `resolvedAt`                                                                                                       | Historie v administraci (B-062, B-063) potřebuje vědět, kdo a kdy nahlášení vyřídil                                                                                                                                                  |
| Uživatel s pořádanými akcemi nebo platbami a skupina s akcemi nejdou smazat (`RESTRICT`), přihlášky a členství se mažou s akcí / skupinou | Akce a platby jsou historie. Smazání účtu (B-080) uživatele anonymizuje, nemaže                                                                                                                                                      |

## Co se seeduje

Seed (`apps/backend/src/scripts/seed/`) je opakovatelný a běží lokálně při `pnpm dev` i na stagingu při každém startu kontejneru:

1. **Číselník aktivit a lokalit** vždy, srovná se s `demo-data.ts` (nic nemaže).
2. **Superadmin** z `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD`, když chybí.
3. **Testovací data**, v produkci jen se `SEED_DEMO_DATA=true`, které má staging v `Dockerfile.deploy`; jinde vypnout jde `SEED_DEMO_DATA=false`:
   - demo data #47 (41 uživatelů, 10 skupin, 59 akcí v Praze),
   - komunita #150 (133 uživatelů, 16 skupin, 304 nadcházejících akcí po Česku); od #181 v ní jsou akce krajských měst, aby měla každá běžná aktivita v Praze a každém krajském městě aspoň 2 akce ([`regional-data.ts`](../apps/backend/src/scripts/seed/data/regional-data.ts)),
   - akce skupin #181 (každá aktivní skupina má nadcházející veřejnou akci a akci jen pro členy, 50 akcí; [`group-events-data.ts`](../apps/backend/src/scripts/seed/data/group-events-data.ts)),
   - proběhlé akce a hodnocení #180 (4 akce demo uživatelů s ukázkovými průměry v [`rating-data.ts`](../apps/backend/src/scripts/seed/data/rating-data.ts)) a #181 (104 dalších proběhlých akcí po Česku i ve skupinách, pár zrušených, mimo jiné ty, na které by se nesešlo minimum lidí; [`past-data.ts`](../apps/backend/src/scripts/seed/data/past-data.ts)); celkem přes 300 hodnocení akce a organizátora a přes 300 hodnocení účastníků.

   Účty se jen doplní. Ostatní data mají verzi (#181): `SEED_DATA_VERSION` v [`seed-content.ts`](../apps/backend/src/scripts/seed/seed/seed-content.ts) proti řádku v `seed_state`. Při rozdílu seed v jedné transakci smaže akce a skupiny, které vložil předchozí seed (jejich id jsou v `seed_state.eventIds` a `groupIds`; data před #181 pozná podle obsahu), vrátí profily seedových účtů podle dat, vloží všechno znovu s čerstvými termíny a zapíše verzi i s id nových řádků. Co založili testeři, i pod demo účty, zůstane. Postup pro novou verzi je v [README](../README.md#test-data-versions-181).

Demo účty jsou v [README](../README.md#seeded-users).
