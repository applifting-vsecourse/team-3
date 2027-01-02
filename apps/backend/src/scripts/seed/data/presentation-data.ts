import { venuePoint } from './community-data';
import { demoEvents, demoUsers } from './demo-data';
import type { EventSource } from './demo-rows';
import { groupEvents } from './group-events-data';
import { generatedPastEvents } from './past-data';
import { pastEvents, type PastEventSource } from './rating-data';
import {
  PETRA_APPROVAL_EVENT,
  PETRA_MISSING_EVENT,
  showcaseEvents,
  showcaseNotifications,
  showcasePastEvents,
  type SeedNotification,
} from './showcase-data';
import { stableHash } from './stable-hash';

/**
 * Data pro závěrečnou prezentaci: topování, promování, Plus, uložené akce, čekání na
 * místo, nahlášení, delší historie akcí Petry a hodně upozornění.
 *
 * - Petra (organizator) má Plus, Tomáš (spravce) tarif Free, Jakub (uzivatel) čeká na místo.
 * - Petra a Jakub tu hodnocení nedostávají: jejich průměry popisuje rating-data.ts.
 * - Kontroly dat jsou v presentation-data.spec.ts, převod na řádky v seed/presentation-rows.ts.
 */

export const PLUS_ACCOUNT = 'organizator';
export const FREE_ACCOUNT = 'spravce';

// ---------------------------------------------------------------------------
// Nadcházející akce
// ---------------------------------------------------------------------------

/** Plná akce bez schvalování, na jejíž místo čekají lidé. */
export const FULL_EVENT = 'fin-petra-badminton';
/** Akce pod minimem krátce před začátkem, kterou pořádá účet s Free. */
export const MISSING_SOON_EVENT = 'fin-tomas-futsal';

const approved = (
  userKeys: string[],
): { userKey: string; status: 'approved' }[] =>
  userKeys.map((userKey) => ({ userKey, status: 'approved' }));

export const presentationEvents: EventSource[] = [
  {
    key: FULL_EVENT,
    title: 'Badminton v Holešovicích – čtyřhra',
    description:
      'Jeden kurt, hrajeme čtyřhru a střídáme dvojice. Rakety na půjčení mám dvě.',
    activitySlug: 'badminton',
    schedule: { daysFromNow: 8, time: '18:00' },
    durationMinutes: 90,
    address: 'Tělocvična ZŠ Strossmayerovo náměstí, Praha 7',
    localitySlug: 'praha-7',
    ...venuePoint('Tělocvična ZŠ Strossmayerovo náměstí, Praha 7', 'praha-7'),
    minParticipants: 3,
    maxParticipants: 4,
    price: 120,
    level: 'all',
    approvalMode: 'open',
    visibility: 'public',
    organizerKey: PLUS_ACCOUNT,
    status: 'published',
    participations: approved(['u04', 'u05', 'u06', 'u08']),
  },
  {
    key: MISSING_SOON_EVENT,
    title: 'Futsal na Podvinném mlýně',
    description:
      'Hrajeme tři na tři, sálovky s sebou. Halu máme zaplacenou, chybí už jen pár lidí.',
    activitySlug: 'fotbal',
    schedule: { daysFromNow: 3, time: '19:00' },
    durationMinutes: 90,
    address: 'Hala Podvinný mlýn, Prosecká 1, Praha 9',
    localitySlug: 'praha-9',
    ...venuePoint('Hala Podvinný mlýn, Prosecká 1, Praha 9', 'praha-9'),
    minParticipants: 6,
    maxParticipants: 10,
    price: 100,
    level: 'all',
    approvalMode: 'open',
    visibility: 'public',
    organizerKey: FREE_ACCOUNT,
    status: 'published',
    participations: approved(['u04', 'u12', 'u19', 'u22']),
  },
];

/** Kdo čeká na místo na plné akci, v pořadí: Jakub je na řadě první. */
export const presentationWaitlist: { eventKey: string; userKeys: string[] }[] =
  [{ eventKey: FULL_EVENT, userKeys: ['uzivatel', 'u24', 'u22'] }];

// ---------------------------------------------------------------------------
// Proběhlé a zrušené akce
// ---------------------------------------------------------------------------

type PastPlan = Pick<
  PastEventSource,
  'key' | 'title' | 'activitySlug' | 'daysAgo' | 'time' | 'organizerKey'
> & {
  address: string;
  localitySlug: string;
  min: number;
  max: number;
  /** Kolik lidí se přihlásilo. */
  going: number;
  cancelReason?: string;
};

const STROMOVKA = 'Stromovka, vchod od Výstaviště, Praha 7';
const LETNA = 'Sportovní areál Letná, Milady Horákové, Praha 7';
const VNITROBLOCK = 'Kavárna Vnitroblock, Tusarova 31, Praha 7';
const PODVINAK = 'Hala Podvinný mlýn, Prosecká 1, Praha 9';

const pastPlans: PastPlan[] = [
  {
    key: 'fin-p-petra-volejbal-1',
    title: 'Volejbal na Letné – smíšené týmy',
    activitySlug: 'volejbal',
    // still to be rated a few days after the seed
    daysAgo: 8,
    time: '18:00',
    organizerKey: PLUS_ACCOUNT,
    address: LETNA,
    localitySlug: 'praha-7',
    min: 4,
    max: 12,
    going: 7,
  },
  {
    key: 'fin-p-petra-beh-1',
    title: 'Ranní běh Stromovkou',
    activitySlug: 'beh',
    daysAgo: 20,
    time: '08:00',
    organizerKey: PLUS_ACCOUNT,
    address: STROMOVKA,
    localitySlug: 'praha-7',
    min: 3,
    max: 10,
    going: 5,
  },
  {
    key: 'fin-p-petra-deskovky-1',
    title: 'Deskovky v Holešovicích – kooperativní večer',
    activitySlug: 'deskove-hry',
    daysAgo: 23,
    time: '18:30',
    organizerKey: PLUS_ACCOUNT,
    address: VNITROBLOCK,
    localitySlug: 'praha-7',
    min: 3,
    max: 5,
    going: 5,
  },
  {
    key: 'fin-p-petra-volejbal-2',
    title: 'Volejbal na Letné – hrajeme na tři sety',
    activitySlug: 'volejbal',
    daysAgo: 27,
    time: '18:00',
    organizerKey: PLUS_ACCOUNT,
    address: LETNA,
    localitySlug: 'praha-7',
    min: 4,
    max: 12,
    going: 6,
  },
  {
    key: 'fin-p-petra-beh-2',
    title: 'Intervaly ve Stromovce',
    activitySlug: 'beh',
    daysAgo: 30,
    time: '17:30',
    organizerKey: PLUS_ACCOUNT,
    address: STROMOVKA,
    localitySlug: 'praha-7',
    min: 4,
    max: 8,
    going: 2,
  },
  {
    key: 'fin-p-petra-deskovky-2',
    title: 'Deskovky v Holešovicích – strategické hry',
    activitySlug: 'deskove-hry',
    daysAgo: 38,
    time: '18:30',
    organizerKey: PLUS_ACCOUNT,
    address: VNITROBLOCK,
    localitySlug: 'praha-7',
    min: 3,
    max: 5,
    going: 4,
  },
  {
    key: 'fin-p-petra-zrusena-lide',
    title: 'Deskovky ve Vnitroblocku',
    activitySlug: 'deskove-hry',
    daysAgo: 25,
    time: '18:00',
    organizerKey: PLUS_ACCOUNT,
    address: VNITROBLOCK,
    localitySlug: 'praha-7',
    min: 4,
    max: 6,
    going: 2,
    cancelReason: 'Nesešlo se nás dost, zkusíme to znovu po Novém roce.',
  },
  {
    key: 'fin-p-petra-zrusena-pocasi',
    title: 'Výběh ze Stromovky do Troje',
    activitySlug: 'beh',
    daysAgo: 16,
    time: '09:00',
    organizerKey: PLUS_ACCOUNT,
    address: STROMOVKA,
    localitySlug: 'praha-7',
    min: 3,
    max: 10,
    going: 4,
    cancelReason: 'Ráno má být ledovka, běhat by nebylo bezpečné.',
  },
  {
    key: 'fin-p-tomas-zrusena-lide',
    title: 'Florbal na Podvinném mlýně – druhý termín',
    activitySlug: 'florbal',
    daysAgo: 20,
    time: '20:00',
    organizerKey: FREE_ACCOUNT,
    address: PODVINAK,
    localitySlug: 'praha-9',
    min: 8,
    max: 14,
    going: 4,
    cancelReason: 'Přihlásili se jen čtyři, na dva týmy je to málo.',
  },
  {
    key: 'fin-p-tomas-zrusena-osobni',
    title: 'Badminton na Podvinném mlýně',
    activitySlug: 'badminton',
    daysAgo: 28,
    time: '18:00',
    organizerKey: FREE_ACCOUNT,
    address: PODVINAK,
    localitySlug: 'praha-9',
    min: 2,
    max: 6,
    going: 3,
    cancelReason: 'Ležím s chřipkou, moc se omlouvám.',
  },
  {
    key: 'fin-p-lucie-zrusena-jine',
    title: 'Vánoční pub kvíz v Karlíně',
    activitySlug: 'pub-kviz',
    daysAgo: 10,
    time: '19:00',
    organizerKey: 'u04',
    address: 'Hospoda U Mostu, Sokolovská 76, Praha 8',
    localitySlug: 'praha-8',
    min: 3,
    max: 6,
    going: 4,
    cancelReason: 'Hospoda má ten večer zavřeno kvůli soukromé akci.',
  },
];

/** Demo účty se svým příběhem; do dalších akcí se nepřidávají. */
const NOT_PICKED = new Set([
  PLUS_ACCOUNT,
  FREE_ACCOUNT,
  'uzivatel',
  'neovereny',
]);

const buildPastEvents = (): PastEventSource[] => {
  // nikdo nemá dvě proběhlé akce v jeden den
  const busy = new Set<string>();
  const markBusy = (userKeys: string[], daysAgo: number): void =>
    userKeys.forEach((userKey) => busy.add(`${userKey} ${daysAgo}`));
  for (const event of [
    ...pastEvents,
    ...generatedPastEvents,
    ...showcasePastEvents,
  ]) {
    markBusy([event.organizerKey, ...event.participantKeys], event.daysAgo);
  }
  pastPlans.forEach((plan) => markBusy([plan.organizerKey], plan.daysAgo));

  return pastPlans.map(({ min, max, going, ...plan }) => {
    const rank = (userKey: string): number =>
      stableHash(`${plan.key} ${userKey}`);
    const participantKeys = demoUsers
      .filter(
        (user) =>
          !NOT_PICKED.has(user.key) && !busy.has(`${user.key} ${plan.daysAgo}`),
      )
      .sort(
        (a, b) =>
          Number(b.interestSlugs.includes(plan.activitySlug)) -
            Number(a.interestSlugs.includes(plan.activitySlug)) ||
          rank(a.key) - rank(b.key),
      )
      .slice(0, going)
      .map((user) => user.key);
    markBusy(participantKeys, plan.daysAgo);
    return {
      ...plan,
      durationMinutes: 120,
      ...venuePoint(plan.address, plan.localitySlug),
      minParticipants: min,
      maxParticipants: max,
      participantKeys,
      ratings: [],
      participantRatings: [],
    };
  });
};

export const presentationPastEvents: PastEventSource[] = buildPastEvents();

// ---------------------------------------------------------------------------
// Plus, topování a promování
// ---------------------------------------------------------------------------

/** Kolik hodin před seedem si Petra Plus koupila; vydrží měsíc od platby. */
export const PLUS_PAID_HOURS_AGO = 10 * 24;

export type SeedBoost = {
  kind: 'topping' | 'promotion';
  eventKey: string;
  source: 'plan' | 'purchased';
  /**
   * Kdy začalo: hodiny před seedem, u proběhlé akce hodiny před jejím začátkem.
   * Trvá jako v aplikaci 3 dny, nejdéle do začátku akce.
   */
  hoursBefore: number;
  from: 'seed' | 'start';
};

/** Petřina promovaná akce: Jakub ji má v zájmech a nejde na ni, takže ji vidí doma. */
export const PROMOTED_EVENT = 'e29';

/** Všechno patří Petře. Promování z Plus jí zůstává, jde použít v ukázce. */
export const presentationBoosts: SeedBoost[] = [
  {
    kind: 'topping',
    eventKey: PETRA_APPROVAL_EVENT,
    source: 'plan',
    hoursBefore: 2,
    from: 'seed',
  },
  {
    kind: 'promotion',
    eventKey: PROMOTED_EVENT,
    source: 'purchased',
    hoursBefore: 2,
    from: 'seed',
  },
  // skončené: u akce, které pořád chybí lidé, a u proběhlé
  {
    kind: 'topping',
    eventKey: 'e03',
    source: 'plan',
    hoursBefore: 4 * 24,
    from: 'seed',
  },
  {
    kind: 'topping',
    eventKey: 'p01',
    source: 'purchased',
    hoursBefore: 3 * 24,
    from: 'start',
  },
];

// ---------------------------------------------------------------------------
// Zprávy organizátora
// ---------------------------------------------------------------------------

/** Zpráva účastníkům od organizátora akce. */
export const presentationMessages: {
  eventKey: string;
  subject: string;
  body: string;
  hoursAgo: number;
}[] = [
  {
    eventKey: PETRA_APPROVAL_EVENT,
    subject: 'Které hry vzít s sebou',
    body: 'Beru Ticket to Ride, Azul a Krycí jména.\nJestli máte doma něco, co byste rádi zahráli, vezměte to taky.',
    hoursAgo: 20,
  },
];

// ---------------------------------------------------------------------------
// Uložené akce
// ---------------------------------------------------------------------------

export const presentationSavedEvents: { userKey: string; eventKey: string }[] =
  [
    // Jakub: nadcházející, proběhlá i zrušená
    { userKey: 'uzivatel', eventKey: PETRA_MISSING_EVENT },
    { userKey: 'uzivatel', eventKey: 'e29' },
    { userKey: 'uzivatel', eventKey: FULL_EVENT },
    { userKey: 'uzivatel', eventKey: 'fin-p-petra-volejbal-1' },
    { userKey: 'uzivatel', eventKey: 'e42' },
    { userKey: PLUS_ACCOUNT, eventKey: 'e09' },
    { userKey: PLUS_ACCOUNT, eventKey: 'sr-brno-deskovky' },
  ];

// ---------------------------------------------------------------------------
// Nahlášení
// ---------------------------------------------------------------------------

export type SeedReport = {
  target:
    | { type: 'event' | 'user' | 'group'; key: string }
    /** Hodnocení akce `eventKey` od `userKey`. */
    | { type: 'rating'; eventKey: string; userKey: string };
  reason: 'spam' | 'inappropriate' | 'dangerous' | 'other';
  reporters: { userKey: string; comment?: string; hoursAgo: number }[];
  /** Vyřízené: zamítnuté, nebo smazané hodnocení. Bez něj čeká. */
  closed?: {
    outcome: 'dismissed' | 'rating_deleted';
    note: string;
    hoursAgo: number;
  };
};

export const presentationReports: SeedReport[] = [
  {
    target: { type: 'event', key: 'e10' },
    reason: 'spam',
    reporters: [
      {
        userKey: 'u16',
        comment: 'Stejná akce je tu podruhé pod jiným názvem.',
        hoursAgo: 30,
      },
      { userKey: 'u21', hoursAgo: 8 },
    ],
  },
  {
    target: { type: 'user', key: 'u27' },
    reason: 'inappropriate',
    reporters: [
      {
        userKey: 'u26',
        comment: 'K žádostem o účast píše nevhodné zprávy.',
        hoursAgo: 20,
      },
    ],
  },
  {
    target: { type: 'group', key: 'g-deskovky' },
    reason: 'other',
    reporters: [
      {
        userKey: PLUS_ACCOUNT,
        comment: 'Na žádost o vstup už dlouho nikdo neodpovídá.',
        hoursAgo: 52,
      },
    ],
  },
  {
    target: { type: 'rating', eventKey: 'p04', userKey: 'u10' },
    reason: 'other',
    reporters: [
      {
        userKey: 'u04',
        comment: 'Hodnocení nejspíš patří k jiné akci.',
        hoursAgo: 5,
      },
    ],
  },
  {
    target: { type: 'rating', eventKey: 'p01', userKey: 'u14' },
    reason: 'spam',
    reporters: [{ userKey: PLUS_ACCOUNT, hoursAgo: 44 }],
    closed: {
      outcome: 'rating_deleted',
      note: 'Reklama na cizí akci.',
      hoursAgo: 26,
    },
  },
  {
    target: { type: 'event', key: 'e19' },
    reason: 'dangerous',
    reporters: [
      {
        userKey: 'u33',
        comment: 'Na Petříně se večer špatně svítí.',
        hoursAgo: 6 * 24,
      },
    ],
    closed: {
      outcome: 'dismissed',
      note: 'Trasa vede po osvětlených cestách, akce je v pořádku.',
      hoursAgo: 5 * 24,
    },
  },
];

// ---------------------------------------------------------------------------
// Upozornění
// ---------------------------------------------------------------------------

/** K druhům ze showcase-data.ts navíc hodnocení. */
export type PresentationNotification =
  | SeedNotification
  | {
      userKey: string;
      hoursAgo: number;
      read: boolean;
      type: 'event_rated' | 'participant_rated';
      eventKey: string;
    };

const READ_AFTER_HOURS = 24;

/**
 * Petřina historie: přihlášky, žádosti a hodnocení u jejích akcí, jak by chodily.
 * Skládá se z dat akcí, takže každé upozornění odpovídá tomu, co se stalo.
 */
const buildPetrasNotifications = (): PresentationNotification[] => {
  const notifications: PresentationNotification[] = [];
  const add = (
    hoursAgo: number,
    what:
      | {
          type: 'participant_joined' | 'request_received';
          eventKey: string;
          personKey: string;
        }
      | { type: 'event_rated' | 'participant_rated'; eventKey: string },
  ): void => {
    notifications.push({
      userKey: PLUS_ACCOUNT,
      hoursAgo,
      read: hoursAgo > READ_AFTER_HOURS,
      ...what,
    });
  };

  const told = new Set(
    showcaseNotifications.flatMap((n) =>
      'eventKey' in n && 'personKey' in n && n.userKey === PLUS_ACCOUNT
        ? [`${n.eventKey} ${n.personKey}`]
        : [],
    ),
  );
  [...presentationEvents, ...demoEvents, ...groupEvents, ...showcaseEvents]
    .filter((e) => e.organizerKey === PLUS_ACCOUNT && e.status === 'published')
    .forEach((event, eventIndex) => {
      event.participations
        .filter(
          (p) =>
            // who organizes the event and plays too isn't told about themselves
            p.userKey !== event.organizerKey &&
            !told.has(`${event.key} ${p.userKey}`) &&
            // na akci se schvalováním přijde žádost, ne přihláška
            p.status ===
              (event.approvalMode === 'open' ? 'approved' : 'pending'),
        )
        .forEach((p, index) =>
          add(7 + eventIndex * 21 + index, {
            type:
              event.approvalMode === 'open'
                ? 'participant_joined'
                : 'request_received',
            eventKey: event.key,
            personKey: p.userKey,
          }),
        );
    });

  for (const event of [
    ...pastEvents,
    ...generatedPastEvents,
    ...presentationPastEvents,
  ]) {
    if (event.organizerKey === PLUS_ACCOUNT) {
      event.participantKeys.forEach((personKey, index) =>
        add((event.daysAgo + 2) * 24 + index, {
          type: 'participant_joined',
          eventKey: event.key,
          personKey,
        }),
      );
      event.ratings.forEach((_, index) =>
        add((event.daysAgo - 1) * 24 - index, {
          type: 'event_rated',
          eventKey: event.key,
        }),
      );
    }
    if (event.participantRatings.some((r) => r.userKey === PLUS_ACCOUNT)) {
      add((event.daysAgo - 1) * 24, {
        type: 'participant_rated',
        eventKey: event.key,
      });
    }
  }
  return notifications;
};

export const presentationNotifications: PresentationNotification[] =
  buildPetrasNotifications();
