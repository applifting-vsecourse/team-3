import type { CommunityUser } from './community-data';
import { venuePoint } from './community-data';
import type { DemoActivitySlug } from './demo-data';
import type { EventSource, GroupSource } from './demo-rows';
import type { PastEventSource } from './rating-data';

/**
 * Data pro Sprint Review 5 (#460): víc lidí, skupin a akcí mimo Prahu, přátelé
 * a upozornění demo účtů a dvě další nadcházející akce Petry.
 *
 * - Lidé z Brna, Ostravy, Plzně, Olomouce a Liberce, v každém městě se společnými
 *   zájmy, aby se v Najdi parťáka (#84) navzájem našli. Komunitní akce #150
 *   a #181 si je neberou (rankCandidates vybírá jen z community-data.ts),
 *   takže starší data se nemění.
 * - Jejich skupiny, nadcházející akce na skutečných místech (souřadnice
 *   z venue-coordinates.ts, jinak venuePoint u středu města) a proběhlé akce
 *   s hodnocením akce, organizátora i účastníků.
 * - Petra (organizator) pořádá v Praze akci se schvalováním a čekající žádostí
 *   a akci, které chybí lidi do minima. Obě jsou až za 12 a 15 dní, aby byly
 *   nadcházející i pár dní po seedu.
 * - Přátelství demo účtů (přijatá i čekající v obou směrech) a upozornění
 *   (#86) přečtená i nepřečtená. Text upozornění skládá seed funkcemi
 *   z modules/notification/domain/in-app.ts, takže je stejný jako v aplikaci.
 *
 * Petra a Jakub tu hodnocení nedostávají: jejich průměry popisuje rating-data.ts.
 * Kontroly dat jsou v showcase-data.spec.ts.
 */

const ascii = (text: string): string =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const person = (
  name: string,
  homeLocalitySlug: string,
  interestSlugs: DemoActivitySlug[],
  bio: string,
): CommunityUser => {
  const username = ascii(name).replace(/ /g, '.');
  return {
    key: username,
    name,
    username,
    email: `${username}@example.com`,
    emailVerified: true,
    bio,
    homeLocalitySlug,
    interestSlugs,
  };
};

export const showcaseUsers: CommunityUser[] = [
  // Brno (5): volejbal a běh je spojují
  person(
    'Tereza Kopecká',
    'brno',
    ['volejbal', 'beh', 'joga', 'turistika'],
    'Fyzioterapeutka z Žabovřesk. Volejbal v hale, ráno běh kolem Svratky.',
  ),
  person(
    'Marek Holub',
    'brno',
    ['volejbal', 'badminton', 'deskove-hry', 'beh'],
    'Ve Vodově dávám dohromady smíšenou šestku. Hledám hlavně lidi, kteří chodí pravidelně.',
  ),
  person(
    'Klára Šimková',
    'brno',
    ['beh', 'turistika', 'plavani', 'joga'],
    'Běhám kolem přehrady a o víkendu chodím po Moravském krasu.',
  ),
  person(
    'Filip Moravec',
    'brno',
    ['deskove-hry', 'volejbal', 'stolni-tenis', 'pub-kviz'],
    'Student na VUT. Večer deskovky v Podnebí, v úterý volejbal.',
  ),
  person(
    'Adéla Benešová',
    'brno',
    ['badminton', 'volejbal', 'tanec', 'beh'],
    'Do Brna jsem se přestěhovala za prací a hledám partu na sport.',
  ),
  // Ostrava (3)
  person(
    'Radek Vojtek',
    'ostrava',
    ['beh', 'cyklistika', 'turistika', 'florbal'],
    'Z Poruby, běhám po Dolní oblasti a na kole jezdím do Beskyd.',
  ),
  person(
    'Simona Kubíčková',
    'ostrava',
    ['beh', 'joga', 'plavani'],
    'Vedu večerní běhy pro začátečníky. Tempo podle nejpomalejšího.',
  ),
  person(
    'David Štěpánek',
    'ostrava',
    ['florbal', 'fotbal', 'beh'],
    'Florbal hraju od základky, teď v tělocvičně VŠB.',
  ),
  // Plzeň (2)
  person(
    'Veronika Hálová',
    'plzen',
    ['deskove-hry', 'pub-kviz', 'turistika'],
    'Deskovky u náměstí Republiky každý týden, rád vysvětlím pravidla.',
  ),
  person(
    'Jiří Fiala',
    'plzen',
    ['deskove-hry', 'badminton', 'turistika'],
    'O víkendu chodím na Radyni, přes týden hraju deskovky.',
  ),
  // Olomouc (3)
  person(
    'Nikola Vaňková',
    'olomouc',
    ['turistika', 'beh', 'fotografie'],
    'Chodím na Svatý Kopeček a fotím cestou. Uvítám parťáky na výšlapy.',
  ),
  person(
    'Pavel Zedník',
    'olomouc',
    ['turistika', 'cyklistika', 'volejbal'],
    'Doktorand na UP. Volejbal v hale UP, o víkendu kolo nebo pěšky.',
  ),
  person(
    'Hana Říhová',
    'olomouc',
    ['volejbal', 'turistika', 'joga'],
    'Hraju volejbal od gymplu, teď hledám pravidelnou partu v Olomouci.',
  ),
  // Liberec (2)
  person(
    'Ondřej Kučera',
    'liberec',
    ['lezeni', 'turistika', 'beh'],
    'Lezu v hale TUL a na Ještěd chodím za každého počasí.',
  ),
  person(
    'Lenka Bartáková',
    'liberec',
    ['lezeni', 'joga', 'turistika'],
    'Začala jsem lézt loni a hledám někoho na jištění.',
  ),
];

const key = (name: string): string => ascii(name).replace(/ /g, '.');
const TEREZA = key('Tereza Kopecká');
const MAREK = key('Marek Holub');
const KLARA = key('Klára Šimková');
const FILIP = key('Filip Moravec');
const ADELA = key('Adéla Benešová');
const RADEK = key('Radek Vojtek');
const SIMONA = key('Simona Kubíčková');
const DAVID = key('David Štěpánek');
const VERONIKA = key('Veronika Hálová');
const JIRI = key('Jiří Fiala');
const NIKOLA = key('Nikola Vaňková');
const PAVEL = key('Pavel Zedník');
const HANA = key('Hana Říhová');
const ONDREJ = key('Ondřej Kučera');
const LENKA = key('Lenka Bartáková');

// ---------------------------------------------------------------------------
// Skupiny
// ---------------------------------------------------------------------------

const member = (userKey: string): GroupSource['members'][number] => ({
  userKey,
  role: 'member',
  status: 'active',
});
const admin = (userKey: string): GroupSource['members'][number] => ({
  userKey,
  role: 'admin',
  status: 'active',
});

export const showcaseGroups: GroupSource[] = [
  {
    key: 'sr-g-brno-volejbal',
    name: 'Brněnská smíšená šestka',
    description:
      'Smíšený volejbal v hale Vodova. Hrajeme na pohodu, ale s počítáním. Přijď si zahrát, i když jsi dlouho nehrál.',
    activitySlug: 'volejbal',
    localitySlug: 'brno',
    type: 'public',
    status: 'active',
    members: [admin(MAREK), member(TEREZA), member(FILIP), member(ADELA)],
  },
  {
    key: 'sr-g-ostrava-beh',
    name: 'Ostravští běžci',
    description:
      'Večerní běhy po Ostravě, tempo podle nejpomalejšího. Okruhy 5 až 10 km.',
    activitySlug: 'beh',
    localitySlug: 'ostrava',
    type: 'public',
    status: 'active',
    members: [admin(SIMONA), member(RADEK), member(DAVID)],
  },
  {
    key: 'sr-g-olomouc-turistika',
    name: 'Olomoucké výšlapy',
    description:
      'Víkendové výšlapy z Olomouce: Svatý Kopeček, Litovelské Pomoraví, Jeseníky. Skupina je neveřejná, ať víme, kdo s námi chodí.',
    activitySlug: 'turistika',
    localitySlug: 'olomouc',
    type: 'closed',
    status: 'active',
    members: [
      admin(NIKOLA),
      member(PAVEL),
      {
        userKey: HANA,
        role: 'member',
        status: 'pending',
        message: 'Ahoj, chodím na Kopeček skoro každou sobotu, můžu se přidat?',
      },
    ],
  },
  {
    key: 'sr-g-liberec-lezeni',
    name: 'Lezci pod Ještědem',
    description:
      'Lezení na stěně v hale TUL a v létě na pískovcích. Najdeš tu parťáka na jištění.',
    activitySlug: 'lezeni',
    localitySlug: 'liberec',
    type: 'public',
    status: 'active',
    members: [admin(ONDREJ), member(LENKA)],
  },
];

// ---------------------------------------------------------------------------
// Nadcházející akce
// ---------------------------------------------------------------------------

/** Nadcházející akce: termín ve dnech od seedu. */
export type ShowcaseEvent = Omit<EventSource, 'schedule'> & {
  schedule: { daysFromNow: number; time: string };
};

type EventPlan = Omit<
  ShowcaseEvent,
  'lat' | 'lng' | 'visibility' | 'status' | 'participations'
> & {
  approved: string[];
  pending?: { userKey: string; message?: string }[];
  withdrawn?: string[];
};

const event = (plan: EventPlan): ShowcaseEvent => {
  const { approved, pending = [], withdrawn = [], ...rest } = plan;
  return {
    ...rest,
    ...venuePoint(plan.address, plan.localitySlug),
    visibility: 'public',
    status: 'published',
    participations: [
      ...approved.map((userKey) => ({
        userKey,
        status: 'approved' as const,
      })),
      ...pending.map(({ userKey, message }) => ({
        userKey,
        status: 'pending' as const,
        message,
      })),
      ...withdrawn.map((userKey) => ({
        userKey,
        status: 'withdrawn' as const,
      })),
    ],
  };
};

/** Petřina akce se schvalováním a čekající žádostí (#460). */
export const PETRA_APPROVAL_EVENT = 'sr-petra-deskovky';
/** Petřina akce, které chybí lidi do minima (#460). */
export const PETRA_MISSING_EVENT = 'sr-petra-beh';

export const showcaseEvents: ShowcaseEvent[] = [
  // Petra (organizator) v Praze
  event({
    key: PETRA_APPROVAL_EVENT,
    title: 'Deskovkový večer v Liberálu',
    description:
      'Střední a těžší hry, vysvětlím pravidla. Kvůli místu u stolu schvaluju přihlášky ručně.',
    activitySlug: 'deskove-hry',
    schedule: { daysFromNow: 15, time: '18:30' },
    durationMinutes: 180,
    address: 'Kavárna Liberál, Heřmanova 6, Praha 7',
    localitySlug: 'praha-7',
    minParticipants: 3,
    maxParticipants: 6,
    level: 'all',
    approvalMode: 'approval',
    organizerKey: 'organizator',
    approved: ['uzivatel', 'u15', 'u20'],
    pending: [
      {
        userKey: 'u28',
        message: 'Ahoj, deskovky hraju každý týden a Liberál mám kousek.',
      },
    ],
  }),
  event({
    key: PETRA_MISSING_EVENT,
    title: 'Běh Stromovkou pro začátečníky',
    description:
      'Pět kilometrů v klidném tempu, nikoho nenecháme vzadu. Sraz u vchodu od Výstaviště.',
    activitySlug: 'beh',
    schedule: { daysFromNow: 12, time: '17:30' },
    durationMinutes: 60,
    address: 'Stromovka, vchod od Výstaviště, Praha 7',
    localitySlug: 'praha-7',
    minParticipants: 5,
    maxParticipants: 12,
    level: 'beginner',
    approvalMode: 'open',
    organizerKey: 'organizator',
    approved: ['u14', 'u10'],
    withdrawn: ['u25'],
  }),
  // Brno
  event({
    key: 'sr-brno-volejbal',
    title: 'Smíšený volejbal ve Vodově',
    description: 'Dvě hřiště, smíšené šestky. Míče máme, přines si sálovky.',
    activitySlug: 'volejbal',
    schedule: { daysFromNow: 3, time: '19:00' },
    durationMinutes: 120,
    address: 'Sportovní hala Vodova, Vodova 108, Brno',
    localitySlug: 'brno',
    minParticipants: 6,
    maxParticipants: 12,
    level: 'all',
    approvalMode: 'open',
    organizerKey: MAREK,
    groupKey: 'sr-g-brno-volejbal',
    approved: [TEREZA, FILIP, ADELA],
  }),
  event({
    key: 'sr-brno-beh',
    title: 'Běh kolem Brněnské přehrady',
    description:
      'Okruh kolem přehrady, asi 10 km. Kdo chce kratší, otočí se u Sokolského koupaliště.',
    activitySlug: 'beh',
    schedule: { daysFromNow: 6, time: '09:00' },
    durationMinutes: 90,
    address: 'Přístaviště Bystrc, Brno',
    localitySlug: 'brno',
    minParticipants: 3,
    maxParticipants: 15,
    level: 'all',
    approvalMode: 'open',
    organizerKey: KLARA,
    approved: [TEREZA, MAREK, ADELA],
  }),
  event({
    key: 'sr-brno-deskovky',
    title: 'Deskovky v Podnebí',
    description: 'Hrajeme hlavně kooperativní hry. U stolu je místo pro šest.',
    activitySlug: 'deskove-hry',
    schedule: { daysFromNow: 9, time: '18:00' },
    durationMinutes: 180,
    address: 'Kavárna Podnebí, Údolní 5, Brno',
    localitySlug: 'brno',
    minParticipants: 3,
    maxParticipants: 6,
    approvalMode: 'approval',
    organizerKey: FILIP,
    approved: [MAREK, ADELA],
    pending: [
      {
        userKey: TEREZA,
        message: 'Ahoj, kooperativky miluju, beru i kamarádku.',
      },
    ],
  }),
  // Ostrava
  event({
    key: 'sr-ostrava-beh',
    title: 'Večerní běh Dolní oblastí Vítkovice',
    description: 'Šest kilometrů kolem vysokých pecí, s čelovkou.',
    activitySlug: 'beh',
    schedule: { daysFromNow: 4, time: '18:00' },
    durationMinutes: 60,
    address: 'Dolní oblast Vítkovice, Ruská, Ostrava',
    localitySlug: 'ostrava',
    minParticipants: 3,
    maxParticipants: 10,
    level: 'beginner',
    approvalMode: 'open',
    organizerKey: SIMONA,
    groupKey: 'sr-g-ostrava-beh',
    approved: [RADEK, DAVID],
  }),
  event({
    key: 'sr-ostrava-florbal',
    title: 'Florbal v tělocvičně VŠB',
    description: 'Hrajeme na malé branky, hokejky na půjčení máme dvě.',
    activitySlug: 'florbal',
    schedule: { daysFromNow: 8, time: '20:00' },
    durationMinutes: 90,
    address: 'Tělocvična VŠB, 17. listopadu, Ostrava-Poruba',
    localitySlug: 'ostrava',
    minParticipants: 8,
    maxParticipants: 14,
    price: 80,
    approvalMode: 'open',
    organizerKey: DAVID,
    approved: [RADEK, SIMONA],
  }),
  // Plzeň
  event({
    key: 'sr-plzen-deskovky',
    title: 'Deskovky u náměstí Republiky',
    description: 'Lehčí párty hry na začátek, pak něco delšího.',
    activitySlug: 'deskove-hry',
    schedule: { daysFromNow: 5, time: '18:30' },
    durationMinutes: 180,
    address: 'Herní kavárna u náměstí Republiky, Plzeň',
    localitySlug: 'plzen',
    minParticipants: 3,
    maxParticipants: 6,
    approvalMode: 'open',
    organizerKey: VERONIKA,
    approved: [JIRI],
  }),
  event({
    key: 'sr-plzen-turistika',
    title: 'Na Radyni ze Starého Plzence',
    description:
      'Vlakem do Starého Plzence, nahoru na Radyni a zpět lesem. Asi 12 km.',
    activitySlug: 'turistika',
    schedule: { daysFromNow: 10, time: '09:00' },
    durationMinutes: 300,
    address: 'Nádraží Plzeň-Jižní Předměstí, Plzeň',
    localitySlug: 'plzen',
    minParticipants: 2,
    maxParticipants: 12,
    approvalMode: 'open',
    organizerKey: JIRI,
    approved: [VERONIKA],
  }),
  // Olomouc
  event({
    key: 'sr-olomouc-turistika',
    title: 'Pěšky na Svatý Kopeček',
    description: 'Z Olomouce na Kopeček a zpátky tramvají. Cestou focení.',
    activitySlug: 'turistika',
    schedule: { daysFromNow: 7, time: '10:00' },
    durationMinutes: 240,
    address: 'Konečná tramvaje Svatý Kopeček, Olomouc',
    localitySlug: 'olomouc',
    minParticipants: 3,
    maxParticipants: 15,
    approvalMode: 'open',
    organizerKey: NIKOLA,
    approved: [PAVEL, HANA],
  }),
  event({
    key: 'sr-olomouc-volejbal',
    title: 'Volejbal v hale UP',
    description:
      'Mírně pokročilí, hrajeme na výhru. Žádosti schvaluju podle sestavy.',
    activitySlug: 'volejbal',
    schedule: { daysFromNow: 11, time: '19:00' },
    durationMinutes: 120,
    address: 'Sportovní hala UP, U Sportovní haly 2, Olomouc',
    localitySlug: 'olomouc',
    minParticipants: 6,
    maxParticipants: 12,
    level: 'advanced',
    approvalMode: 'approval',
    organizerKey: HANA,
    approved: [PAVEL],
    pending: [{ userKey: NIKOLA }],
  }),
  // Liberec
  event({
    key: 'sr-liberec-lezeni',
    title: 'Lezení na stěně v hale TUL',
    description: 'Lezeme na laně, jistíme se navzájem. Lano a expresky mám.',
    activitySlug: 'lezeni',
    schedule: { daysFromNow: 5, time: '18:00' },
    durationMinutes: 120,
    address: 'Sportovní hala TUL, Voroněžská, Liberec',
    localitySlug: 'liberec',
    minParticipants: 2,
    maxParticipants: 6,
    level: 'beginner',
    equipment: 'Lezečky a sedák, půjčit se dají na místě.',
    approvalMode: 'open',
    organizerKey: ONDREJ,
    groupKey: 'sr-g-liberec-lezeni',
    approved: [LENKA],
  }),
  event({
    key: 'sr-liberec-jested',
    title: 'Výšlap na Ještěd',
    description: 'Z Horního Hanychova po červené nahoru, dolů lanovkou.',
    activitySlug: 'turistika',
    schedule: { daysFromNow: 12, time: '09:30' },
    durationMinutes: 240,
    address: 'Konečná tramvaje Horní Hanychov, Liberec',
    localitySlug: 'liberec',
    minParticipants: 3,
    maxParticipants: 12,
    approvalMode: 'open',
    organizerKey: LENKA,
    approved: [ONDREJ],
  }),
];

// ---------------------------------------------------------------------------
// Proběhlé akce s hodnocením
// ---------------------------------------------------------------------------

type PastPlan = Omit<PastEventSource, 'lat' | 'lng'>;

const past = (plan: PastPlan): PastEventSource => ({
  ...plan,
  ...venuePoint(plan.address, plan.localitySlug),
});

export const showcasePastEvents: PastEventSource[] = [
  past({
    key: 'sr-p-brno-volejbal',
    title: 'Smíšený volejbal ve Vodově',
    activitySlug: 'volejbal',
    daysAgo: 7,
    time: '19:00',
    durationMinutes: 120,
    address: 'Sportovní hala Vodova, Vodova 108, Brno',
    localitySlug: 'brno',
    minParticipants: 3,
    maxParticipants: 12,
    organizerKey: MAREK,
    groupKey: 'sr-g-brno-volejbal',
    participantKeys: [TEREZA, FILIP, ADELA],
    ratings: [
      {
        userKey: TEREZA,
        eventStars: 5,
        organizerStars: 5,
        comment: 'Vyrovnané týmy a skvělá nálada.',
      },
      { userKey: FILIP, eventStars: 4, organizerStars: 5 },
      {
        userKey: ADELA,
        eventStars: 5,
        organizerStars: 4,
        comment: 'Super parta, jen jsme začali o deset minut později.',
      },
    ],
    participantRatings: [
      { userKey: TEREZA, stars: 5, comment: 'Spolehlivá nahrávačka.' },
      { userKey: FILIP, stars: 4 },
      { userKey: ADELA, stars: 5 },
    ],
  }),
  past({
    key: 'sr-p-brno-beh',
    title: 'Běh kolem Brněnské přehrady',
    activitySlug: 'beh',
    daysAgo: 14,
    time: '09:00',
    durationMinutes: 90,
    address: 'Přístaviště Bystrc, Brno',
    localitySlug: 'brno',
    minParticipants: 2,
    maxParticipants: 15,
    organizerKey: KLARA,
    participantKeys: [TEREZA, MAREK],
    ratings: [
      { userKey: TEREZA, eventStars: 5, organizerStars: 5 },
      {
        userKey: MAREK,
        eventStars: 4,
        organizerStars: 5,
        comment: 'Krásná trasa, příště klidně delší.',
      },
    ],
    participantRatings: [
      { userKey: TEREZA, stars: 5 },
      { userKey: MAREK, stars: 5 },
    ],
  }),
  past({
    key: 'sr-p-ostrava-beh',
    title: 'Večerní běh Dolní oblastí Vítkovice',
    activitySlug: 'beh',
    daysAgo: 10,
    time: '18:00',
    durationMinutes: 60,
    address: 'Dolní oblast Vítkovice, Ruská, Ostrava',
    localitySlug: 'ostrava',
    minParticipants: 2,
    maxParticipants: 10,
    organizerKey: SIMONA,
    groupKey: 'sr-g-ostrava-beh',
    participantKeys: [RADEK, DAVID],
    ratings: [
      {
        userKey: RADEK,
        eventStars: 5,
        organizerStars: 5,
        comment: 'Pece v noci jsou zážitek.',
      },
      { userKey: DAVID, eventStars: 3, organizerStars: 4 },
    ],
    participantRatings: [
      { userKey: RADEK, stars: 5 },
      {
        userKey: DAVID,
        stars: 3,
        comment: 'Odchod v půlce bez omluvy.',
      },
    ],
  }),
  past({
    key: 'sr-p-plzen-deskovky',
    title: 'Deskovky u náměstí Republiky',
    activitySlug: 'deskove-hry',
    daysAgo: 12,
    time: '18:30',
    durationMinutes: 180,
    address: 'Herní kavárna u náměstí Republiky, Plzeň',
    localitySlug: 'plzen',
    minParticipants: 1,
    maxParticipants: 6,
    organizerKey: VERONIKA,
    participantKeys: [JIRI],
    ratings: [
      {
        userKey: JIRI,
        eventStars: 5,
        organizerStars: 5,
        comment: 'Pravidla vysvětlená za pět minut, díky.',
      },
    ],
    participantRatings: [{ userKey: JIRI, stars: 5 }],
  }),
  past({
    key: 'sr-p-olomouc-turistika',
    title: 'Pěšky na Svatý Kopeček',
    activitySlug: 'turistika',
    daysAgo: 9,
    time: '10:00',
    durationMinutes: 240,
    address: 'Konečná tramvaje Svatý Kopeček, Olomouc',
    localitySlug: 'olomouc',
    minParticipants: 2,
    maxParticipants: 15,
    organizerKey: NIKOLA,
    participantKeys: [PAVEL, HANA],
    ratings: [
      { userKey: PAVEL, eventStars: 4, organizerStars: 4 },
      {
        userKey: HANA,
        eventStars: 5,
        organizerStars: 5,
        comment: 'Pěkné tempo a nádherný výhled.',
      },
    ],
    participantRatings: [
      { userKey: PAVEL, stars: 4 },
      { userKey: HANA, stars: 5, comment: 'Vždycky včas na srazu.' },
    ],
  }),
  past({
    key: 'sr-p-liberec-lezeni',
    title: 'Lezení na stěně v hale TUL',
    activitySlug: 'lezeni',
    daysAgo: 6,
    time: '18:00',
    durationMinutes: 120,
    address: 'Sportovní hala TUL, Voroněžská, Liberec',
    localitySlug: 'liberec',
    minParticipants: 1,
    maxParticipants: 6,
    organizerKey: ONDREJ,
    groupKey: 'sr-g-liberec-lezeni',
    participantKeys: [LENKA],
    ratings: [
      {
        userKey: LENKA,
        eventStars: 5,
        organizerStars: 5,
        comment: 'Trpělivé jištění, konečně jsem dolezla nahoru.',
      },
    ],
    participantRatings: [{ userKey: LENKA, stars: 5 }],
  }),
];

// ---------------------------------------------------------------------------
// Přátelé (#307)
// ---------------------------------------------------------------------------

export type SeedFriendship = {
  requesterKey: string;
  addresseeKey: string;
  status: 'pending' | 'accepted';
  /** Kolik dní před seedem žádost přišla. */
  daysAgo: number;
};

export const showcaseFriendships: SeedFriendship[] = [
  // demo účty mezi sebou
  {
    requesterKey: 'uzivatel',
    addresseeKey: 'organizator',
    status: 'accepted',
    daysAgo: 6,
  },
  {
    requesterKey: 'organizator',
    addresseeKey: 'spravce',
    status: 'accepted',
    daysAgo: 20,
  },
  {
    requesterKey: 'spravce',
    addresseeKey: 'uzivatel',
    status: 'accepted',
    daysAgo: 3,
  },
  // Jakub: další přátelé, žádost k němu (v Najdi parťáka „Posílá ti žádost“) a od něj
  {
    requesterKey: 'u24',
    addresseeKey: 'uzivatel',
    status: 'accepted',
    daysAgo: 12,
  },
  {
    requesterKey: 'uzivatel',
    addresseeKey: 'u10',
    status: 'accepted',
    daysAgo: 9,
  },
  {
    requesterKey: 'u15',
    addresseeKey: 'uzivatel',
    status: 'pending',
    daysAgo: 1,
  },
  {
    requesterKey: 'uzivatel',
    addresseeKey: 'u31',
    status: 'pending',
    daysAgo: 2,
  },
  // Petra
  {
    requesterKey: 'organizator',
    addresseeKey: 'u14',
    status: 'accepted',
    daysAgo: 30,
  },
  {
    requesterKey: 'u04',
    addresseeKey: 'organizator',
    status: 'pending',
    daysAgo: 1,
  },
  // Tomáš: Eliška Němcová má pak s Jakubem dva společné přátele (Petru a Tomáše) a
  // karta v Najdi parťáka ukáže „2 společní přátelé“ (#477, review #510)
  {
    requesterKey: 'u14',
    addresseeKey: 'spravce',
    status: 'accepted',
    daysAgo: 14,
  },
  {
    requesterKey: 'spravce',
    addresseeKey: 'u24',
    status: 'accepted',
    daysAgo: 10,
  },
  // Veronika Růžičková (u18) je v Jakubově balíčku Najdi parťáka hned nahoře; s Petrou a
  // Tomášem má s ním dva společné přátele a karta ukáže „2 společní přátelé“ (#477, review #510)
  {
    requesterKey: 'u18',
    addresseeKey: 'organizator',
    status: 'accepted',
    daysAgo: 16,
  },
  {
    requesterKey: 'spravce',
    addresseeKey: 'u18',
    status: 'accepted',
    daysAgo: 7,
  },
  // lidé mimo Prahu
  {
    requesterKey: MAREK,
    addresseeKey: TEREZA,
    status: 'accepted',
    daysAgo: 15,
  },
  { requesterKey: FILIP, addresseeKey: MAREK, status: 'accepted', daysAgo: 8 },
  { requesterKey: ADELA, addresseeKey: TEREZA, status: 'pending', daysAgo: 1 },
  {
    requesterKey: SIMONA,
    addresseeKey: RADEK,
    status: 'accepted',
    daysAgo: 11,
  },
  { requesterKey: PAVEL, addresseeKey: NIKOLA, status: 'accepted', daysAgo: 9 },
  {
    requesterKey: VERONIKA,
    addresseeKey: JIRI,
    status: 'accepted',
    daysAgo: 12,
  },
  { requesterKey: ONDREJ, addresseeKey: LENKA, status: 'accepted', daysAgo: 6 },
];

// ---------------------------------------------------------------------------
// Upozornění (#86)
// ---------------------------------------------------------------------------

/**
 * Upozornění v centru. Text se skládá při seedu funkcemi z in-app.ts; tady je jen
 * druh, čeho se týká a kdo ho vyvolal.
 */
export type SeedNotification = {
  userKey: string;
  /** Kolik hodin před seedem přišlo. */
  hoursAgo: number;
  read: boolean;
} & (
  | {
      type: 'request_received' | 'participant_joined' | 'participant_left';
      eventKey: string;
      personKey: string;
    }
  | { type: 'request_approved' | 'request_rejected'; eventKey: string }
  | { type: 'event_changed'; eventKey: string; change: 'when' | 'place' }
  | { type: 'group_announcement'; groupKey: string; subject: string }
  | { type: 'group_join_request'; groupKey: string; personKey: string }
  | { type: 'friend_request' | 'friend_accepted'; personKey: string }
);

export const showcaseNotifications: SeedNotification[] = [
  // Petra (organizator)
  {
    userKey: 'organizator',
    type: 'request_received',
    eventKey: PETRA_APPROVAL_EVENT,
    personKey: 'u28',
    hoursAgo: 2,
    read: false,
  },
  {
    userKey: 'organizator',
    type: 'participant_joined',
    eventKey: PETRA_MISSING_EVENT,
    personKey: 'u10',
    hoursAgo: 5,
    read: false,
  },
  {
    userKey: 'organizator',
    type: 'friend_request',
    personKey: 'u04',
    hoursAgo: 20,
    read: false,
  },
  {
    userKey: 'organizator',
    type: 'participant_left',
    eventKey: PETRA_MISSING_EVENT,
    personKey: 'u25',
    hoursAgo: 30,
    read: true,
  },
  {
    userKey: 'organizator',
    type: 'friend_request',
    personKey: 'uzivatel',
    hoursAgo: 6 * 24 + 2,
    read: true,
  },
  {
    userKey: 'organizator',
    type: 'friend_accepted',
    personKey: 'spravce',
    hoursAgo: 20 * 24 - 3,
    read: true,
  },
  // Jakub (uzivatel)
  {
    userKey: 'uzivatel',
    type: 'request_approved',
    eventKey: PETRA_APPROVAL_EVENT,
    hoursAgo: 3,
    read: false,
  },
  {
    userKey: 'uzivatel',
    type: 'friend_request',
    personKey: 'u15',
    hoursAgo: 18,
    read: false,
  },
  {
    userKey: 'uzivatel',
    type: 'event_changed',
    eventKey: PETRA_APPROVAL_EVENT,
    change: 'when',
    hoursAgo: 26,
    read: true,
  },
  {
    userKey: 'uzivatel',
    type: 'group_announcement',
    groupKey: 'g-florbal',
    subject: 'Změna šatny',
    hoursAgo: 2 * 24,
    read: true,
  },
  {
    userKey: 'uzivatel',
    type: 'friend_accepted',
    personKey: 'organizator',
    hoursAgo: 6 * 24,
    read: true,
  },
  // Tomáš (spravce)
  {
    userKey: 'spravce',
    type: 'group_join_request',
    groupKey: 'g-florbal-pokrocili',
    personKey: 'uzivatel',
    hoursAgo: 4,
    read: false,
  },
  {
    userKey: 'spravce',
    type: 'group_join_request',
    groupKey: 'g-badminton',
    personKey: 'u38',
    hoursAgo: 28,
    read: true,
  },
  {
    userKey: 'spravce',
    type: 'friend_accepted',
    personKey: 'uzivatel',
    hoursAgo: 3 * 24,
    read: true,
  },
  // lidé mimo Prahu
  {
    userKey: MAREK,
    type: 'participant_joined',
    eventKey: 'sr-brno-volejbal',
    personKey: ADELA,
    hoursAgo: 7,
    read: false,
  },
  {
    userKey: FILIP,
    type: 'request_received',
    eventKey: 'sr-brno-deskovky',
    personKey: TEREZA,
    hoursAgo: 9,
    read: false,
  },
  {
    userKey: TEREZA,
    type: 'friend_request',
    personKey: ADELA,
    hoursAgo: 15,
    read: false,
  },
];
