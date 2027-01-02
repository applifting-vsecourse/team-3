import { EventNotificationEmailProps } from '@/core/email/templates/event-notification';
import {
  Headcount,
  takenPlaces,
  wouldOverfill,
} from '@/modules/event/domain/capacity';
import { formatRange, formatShortWhen, formatWhen } from './format-when';
import {
  EventChange,
  EventNotification,
  FriendNotification,
  GroupMemberRemovedNotification,
  GroupRequestNotification,
  NotifiedAnnouncement,
  NotifiedEvent,
  NotifiedEventMessage,
  NotifiedGroup,
} from './notification';

/** What the e-mail needs besides the notification itself. */
export type MessageContext = {
  event: NotifiedEvent;
  /** The person the notification is about (the applicant, the one who left). */
  person: { name: string } | null;
  frontendUrl: string;
  /**
   * The organizer's copy of a change or a cancellation someone else made (QA-A177, review
   * #694): theirs to know of, not a hint to sign out of their own event.
   */
  isForOrganizer?: boolean;
  /** The copy of a change for who waits for a place: they have none to give up. */
  isForWaiting?: boolean;
};

/** One e-mail as the user will read it. */
export type ComposedMessage = {
  subject: string;
  email: EventNotificationEmailProps;
};

const eventUrl = (frontendUrl: string, eventId: string, tail = ''): string =>
  new URL(`/akce/${eventId}${tail}`, frontendUrl).toString();

const quoted = (title: string): string => `„${title}“`;

const changeDetails = (
  change: EventChange,
): EventNotificationEmailProps['details'] => {
  const details: EventNotificationEmailProps['details'] = [];
  if (change.when) {
    details.push({
      label: 'Nový termín',
      value: `${formatRange(change.when.to.startsAt, change.when.to.endsAt)} (dříve ${formatRange(change.when.from.startsAt, change.when.from.endsAt)})`,
    });
  }
  if (change.place) {
    const { from, to } = change.place;
    details.push(
      from === to
        ? { label: 'Místo', value: `${to} (poloha na mapě se změnila)` }
        : { label: 'Nové místo', value: `${to} (dříve ${from})` },
    );
  }
  if (change.price) {
    details.push({
      label: 'Cena',
      value: `${capitalized(priceText(change.price.to))} (dříve ${priceText(change.price.from)})`,
    });
  }
  return details;
};

const czk = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 });

/** As the detail says it (#543): 0 is free, null was never given. */
const priceText = (priceCzk: number | null): string =>
  priceCzk === null
    ? 'neuvedena'
    : priceCzk === 0
      ? 'zdarma'
      : `${czk.format(priceCzk)} Kč na osobu`;

const capitalized = (text: string): string =>
  text.charAt(0).toLocaleUpperCase('cs') + text.slice(1);

// the verb agrees with the first noun: „změnil termín“, „změnilo místo“,
// „změnila cena“; „se změnil termín, místo i cena“
export const whatChanged = (change: EventChange): string => {
  const nouns = [
    change.when ? 'termín' : null,
    change.place ? 'místo' : null,
    change.price ? 'cena' : null,
  ].filter((noun): noun is string => noun !== null);
  const verb = { termín: 'změnil', místo: 'změnilo', cena: 'změnila' }[
    nouns[0] as 'termín' | 'místo' | 'cena'
  ];
  const list =
    nouns.length > 1
      ? `${nouns.slice(0, -1).join(', ')} i ${nouns[nouns.length - 1]}`
      : nouns[0];
  return `se ${verb} ${list}`;
};

/**
 * A place the group's admins took (QA-A077): not „už nejde“, as if they left themselves; no
 * gender, so the name leads.
 */
export const removedByGroupText = (name: string, title: string): string =>
  `${name}: přihlášku na akci ${title} odebrala správa skupiny.`;

/**
 * What every e-mail about an event says (#177). Czech and „ty“ like the app
 * (DESIGN.md › Copy); the organizer may be a woman or a man, so the texts
 * name no gender: „žádost byla schválena“, not „organizátor schválil“.
 * Every message carries a link to the event: the participants' to its page,
 * the organizer's to its management where there is something to do.
 */
export const composeMessage = (
  notification: EventNotification,
  {
    event,
    person,
    frontendUrl,
    isForOrganizer = false,
    isForWaiting = false,
  }: MessageContext,
): ComposedMessage => {
  const title = quoted(event.title);
  const when = formatRange(event.startsAt, event.endsAt);
  const termin = { label: 'Termín', value: when };
  const name = person?.name ?? 'Někdo';
  const page = eventUrl(frontendUrl, event.id);

  switch (notification.type) {
    case 'request-received':
      return {
        subject: `Nová žádost o účast: ${event.title}`,
        email: {
          preview: `${name} se chce zúčastnit akce ${title}.`,
          heading: 'Nová žádost o účast',
          paragraphs: [
            `${name} se chce zúčastnit akce ${title}. Žádost čeká na tvoje rozhodnutí.`,
          ],
          details: [termin],
          quote: notification.message
            ? { label: 'Zpráva k žádosti', text: notification.message }
            : null,
          action: {
            label: 'Vyřídit žádost',
            // the requests in the detail's „Správa akce“ (#557)
            url: eventUrl(frontendUrl, event.id, '#zadosti'),
          },
        },
      };
    case 'participant-removed':
      return {
        subject: `Už nemáš místo na akci: ${event.title}`,
        email: {
          preview: `Tvoje přihláška na akci ${title} byla odebrána.`,
          heading: 'Přihláška odebrána',
          paragraphs: [
            `Tvoje přihláška na akci ${title} byla odebrána.`,
            'Znovu se na tuhle akci přihlásit nejde. Na jiné akce se přihlásit můžeš.',
          ],
          details: [termin],
          quote: null,
          action: { label: 'Zobrazit akci', url: page },
        },
      };
    case 'request-decided':
      return notification.outcome === 'approved'
        ? {
            subject: `Máš místo na akci: ${event.title}`,
            email: {
              preview: `Tvoje žádost o účast na akci ${title} byla schválena.`,
              heading: 'Máš místo',
              paragraphs: [
                `Tvoje žádost o účast na akci ${title} byla schválena.`,
                'Když nemůžeš přijít, odhlas se, ať se místo uvolní pro někoho dalšího.',
              ],
              details: [termin, { label: 'Místo', value: event.address }],
              quote: null,
              action: { label: 'Zobrazit akci', url: page },
            },
          }
        : notification.outcome === 'expired'
          ? {
              subject: `Žádost o účast už vyřídit nejde: ${event.title}`,
              email: {
                preview: `Akce ${title} začala dřív, než byla tvoje žádost vyřízená.`,
                heading: 'Žádost zůstala nevyřízená',
                paragraphs: [
                  `Akce ${title} začala dřív, než byla tvoje žádost vyřízená. Schválit ani zamítnout ji už nejde.`,
                  'Na jiné akce se přihlásit můžeš.',
                ],
                details: [],
                quote: null,
                action: {
                  label: 'Najít jinou akci',
                  url: new URL('/akce', frontendUrl).toString(),
                },
              },
            }
          : {
              subject: `Žádost o účast nebyla přijata: ${event.title}`,
              email: {
                preview: `Tvoje žádost o účast na akci ${title} nebyla přijata.`,
                heading: 'Žádost nebyla přijata',
                paragraphs: [
                  `Tvoje žádost o účast na akci ${title} nebyla přijata.`,
                  'Na jiné akce se přihlásit můžeš.',
                ],
                details: [],
                quote: null,
                action: { label: 'Zobrazit akci', url: page },
              },
            };
    case 'event-changed':
      return {
        subject: `Změna u akce: ${event.title}`,
        email: {
          preview: `U akce ${title} ${whatChanged(notification.change)}.`,
          heading: isForOrganizer ? 'Tvoje akce se změnila' : 'Akce se změnila',
          paragraphs: isForOrganizer
            ? [
                `U tvé akce ${title} ${whatChanged(notification.change)}.`,
                'Změnu udělal správce skupiny nebo správce HobbyHubu, ne ty. Účastníkům přišlo upozornění.',
              ]
            : [
                `U akce ${title} ${whatChanged(notification.change)}.`,
                isForWaiting
                  ? 'Pořád na ní čekáš na místo. Když ti nové podmínky nevyhovují, přestaň na něj čekat.'
                  : 'Zkontroluj, jestli ti nové podmínky vyhovují. Když ne, odhlas se z akce nebo stáhni žádost.',
              ],
          details: changeDetails(notification.change),
          quote: null,
          action: { label: 'Zobrazit akci', url: page },
        },
      };
    case 'event-cancelled':
      return {
        subject: `Akce zrušena: ${event.title}`,
        email: {
          preview: `Akce ${title} byla zrušena.`,
          heading: 'Akce byla zrušena',
          paragraphs: isForOrganizer
            ? [
                `Tvoje akce ${title}, která měla být ${when}, byla zrušena. Zrušil ji správce skupiny, ne ty. Účastníkům přišlo upozornění.`,
              ]
            : [`Akce ${title}, která měla být ${when}, byla zrušena.`],
          details: [],
          quote: event.cancelReason
            ? { label: 'Důvod zrušení', text: event.cancelReason }
            : null,
          action: { label: 'Zobrazit akci', url: page },
        },
      };
    case 'event-repeated':
      return {
        subject: `Další termín: ${event.title}`,
        email: {
          preview: `${name} pořádá další termín akce ${title}.`,
          heading: 'Další termín',
          paragraphs: [
            `${name} pořádá další termín akce ${title}. Dáváme ti vědět, protože minule to bylo i s tebou.`,
          ],
          details: [termin, { label: 'Místo', value: event.address }],
          quote: null,
          action: { label: 'Zobrazit akci', url: page },
        },
      };
    // PO-08 (#547): the e-mail says how the place is given, it isn't held for anybody
    case 'place-freed':
      return {
        subject: `Uvolnilo se místo: ${event.title}`,
        email: {
          preview: `Na akci ${title} se uvolnilo místo.`,
          heading: 'Uvolnilo se místo',
          paragraphs: [
            `Na akci ${title}, která bude ${when}, se uvolnilo místo. Čekáš na něj, tak ti dáváme vědět.`,
            // with approval the organizer decides, nobody gets it for being first (review #628)
            event.approvalMode === 'approval'
              ? 'Pošli žádost o účast, rozhodne organizátor.'
              : // given by itself only until a day before the start (#79)
                'Do začátku zbývá méně než 24 hodin, takže místo nikomu nepřidělujeme. Dostane ho, kdo se přihlásí první.',
          ],
          details: [],
          quote: null,
          action: {
            label:
              event.approvalMode === 'approval'
                ? 'Poslat žádost'
                : 'Přihlásit se na akci',
            url: page,
          },
        },
      };
    case 'place-assigned':
      return {
        subject: `Máš místo na akci: ${event.title}`,
        email: {
          preview: `Na akci ${title} se uvolnilo místo a je tvoje.`,
          heading: 'Máš místo',
          paragraphs: [
            `Na akci ${title} se uvolnilo místo. Z lidí, kteří na něj čekají, jsi na řadě ty, takže je tvoje.`,
            'Když nemůžeš přijít, odhlas se, ať místo dostane další v pořadí.',
          ],
          details: [termin, { label: 'Místo', value: event.address }],
          quote: null,
          action: { label: 'Zobrazit akci', url: page },
        },
      };
    case 'event-hidden':
      return {
        subject: `Akce skrytá správou HobbyHubu: ${event.title}`,
        email: {
          preview: `Akce ${title} je skrytá správou HobbyHubu.`,
          heading: 'Akce je skrytá',
          paragraphs: [
            `Akce ${title}, která měla být ${when}, je skrytá správou HobbyHubu. Ostatní ji teď nevidí a přihlášení se dozvěděli, že už není dostupná.`,
          ],
          details: [],
          quote: { label: 'Důvod', text: notification.reason },
          // the event is the superadmin's only now, also in Moje (review #507): no link to it
          action: {
            label: 'Otevřít HobbyHub',
            url: new URL('/', frontendUrl).toString(),
          },
        },
      };
    // the participants by e-mail too, without the reason (review #507): as a cancel
    case 'event-hidden-participants':
      return {
        subject: `Akce už není dostupná: ${event.title}`,
        email: {
          preview: `Akce ${title} už není dostupná.`,
          heading: 'Akce už není dostupná',
          paragraphs: [
            `Akce ${title}, která měla být ${when}, už není dostupná.`,
            'Na jiné akce se přihlásit můžeš.',
          ],
          details: [],
          quote: null,
          action: {
            label: 'Najít jinou akci',
            url: new URL('/akce', frontendUrl).toString(),
          },
        },
      };
    case 'participant-joined':
      return {
        subject: `Nová přihláška: ${event.title}`,
        email: {
          preview: `${name} jde na akci ${title}.`,
          heading: 'Nová přihláška',
          paragraphs: [`${name} jde na akci ${title}.`],
          details: [
            termin,
            {
              label: 'Přihlášených',
              value: approvedOfMax(event),
            },
          ],
          quote: null,
          action: {
            label: 'Zobrazit účastníky',
            url: eventUrl(frontendUrl, event.id, '#ucastnici'),
          },
        },
      };
    case 'participant-left': {
      const isRemoved = notification.reason === 'removed';
      const first = isRemoved
        ? removedByGroupText(name, title)
        : `${name} už na akci ${title} nejde.`;
      return {
        subject: `${isRemoved ? 'Odebrání z akce' : 'Odhlášení z akce'}: ${event.title}`,
        email: {
          preview: first,
          heading: isRemoved ? 'Odebrání z akce' : 'Odhlášení z akce',
          // a place to fill only where there is a maximum (QA-A160), and not when somebody has
          // it already: who waited longest gets it in the moment it is freed
          paragraphs: [
            event.maxParticipants === null ||
            wouldOverfill(event.maxParticipants, event, 1)
              ? first
              : `${first} Místo je zase volné.`,
          ],
          details: [
            termin,
            {
              label: 'Přihlášených',
              value: approvedOfMax(event),
            },
          ],
          quote: null,
          action: {
            label: 'Zobrazit účastníky',
            url: eventUrl(frontendUrl, event.id, '#ucastnici'),
          },
        },
      };
    }
  }
};

// the mail client's preview line: the start of the text, on one line
const PREVIEW_LENGTH = 140;
const previewOf = (text: string): string => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > PREVIEW_LENGTH
    ? `${line.slice(0, PREVIEW_LENGTH - 1).trimEnd()}…`
    : line;
};

// blank lines split paragraphs; a single line break stays inside one
const paragraphsOf = (text: string): string[] =>
  text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

/**
 * A group announcement (#194, Figma E-01 type 8): the subject names the
 * group, the heading and the text are the admin's own words, kept as they
 * wrote them (paragraphs split at blank lines), and the button leads to the
 * group's page, where the announcement is too.
 */
export const composeAnnouncement = (
  announcement: NotifiedAnnouncement,
  frontendUrl: string,
): ComposedMessage => ({
  subject: `${announcement.group.name}: ${announcement.subject}`,
  email: {
    preview: previewOf(announcement.body),
    heading: announcement.subject,
    paragraphs: paragraphsOf(announcement.body),
    details: [],
    quote: null,
    action: {
      label: 'Stránka skupiny',
      url: new URL(`/skupiny/${announcement.group.id}`, frontendUrl).toString(),
    },
  },
});

/**
 * The organizer's message to the participants (#176, Figma E-01 type 7):
 * „{akce}: {předmět}“, the heading and the text are the organizer's own
 * words, kept as they wrote them, and the button leads to the event's
 * detail, where the message is too.
 */
export const composeEventMessage = (
  message: NotifiedEventMessage,
  frontendUrl: string,
): ComposedMessage => ({
  subject: `${message.event.title}: ${message.subject}`,
  email: {
    preview: previewOf(message.body),
    heading: message.subject,
    paragraphs: paragraphsOf(message.body),
    details: [],
    quote: null,
    action: {
      label: 'Detail akce',
      url: eventUrl(frontendUrl, message.event.id),
    },
  },
});

/**
 * Friends (#307, #86): a request leads to the requests waiting for the
 * user, an acceptance to the new friend's profile. The first line is the
 * upozornění in the centre, word for word.
 */
export const composeFriendMessage = (
  notification: FriendNotification,
  person: { id: string; name: string },
  frontendUrl: string,
): ComposedMessage =>
  notification.type === 'friend-invite-joined'
    ? composeInviteJoinedMessage(notification.friendship, person, frontendUrl)
    : notification.type === 'friend-request'
      ? {
          subject: `Žádost o přátelství: ${person.name}`,
          email: {
            preview: `${person.name} ti posílá žádost o přátelství.`,
            heading: 'Nová žádost o přátelství',
            paragraphs: [
              `${person.name} ti posílá žádost o přátelství.`,
              'Když ji přijmeš, uvidíte navzájem, na které akce jdete.',
            ],
            details: [],
            quote: null,
            action: {
              label: 'Zobrazit žádost',
              url: new URL(
                '/profil/pratele?tab=zadosti',
                frontendUrl,
              ).toString(),
            },
          },
        }
      : {
          subject: `Jste přátelé: ${person.name}`,
          email: {
            preview: `${person.name} a ty jste teď přátelé.`,
            heading: 'Jste přátelé',
            paragraphs: [
              `${person.name} a ty jste teď přátelé.`,
              'Na profilu teď uvidíš, na které akce jde.',
            ],
            details: [],
            quote: null,
            action: {
              label: 'Zobrazit profil',
              url: new URL(
                `/uzivatele/${encodeURIComponent(person.id)}`,
                frontendUrl,
              ).toString(),
            },
          },
        };

/**
 * The first line of „joined through your invite“ (#406, #554), the upozornění word for word.
 * Gender-neutral (DESIGN.md › Copy): „je nově“, never „se zaregistroval/a“.
 */
export const inviteJoinedText = (
  name: string,
  friendship: 'requested' | 'friends' | null,
): string =>
  friendship === 'requested'
    ? `${name} je nově na HobbyHubu díky tvé pozvánce a posílá ti žádost o přátelství.`
    : friendship === 'friends'
      ? `${name} je nově na HobbyHubu díky tvé pozvánce. Jste přátelé.`
      : `${name} je nově na HobbyHubu díky tvé pozvánce.`;

/**
 * Somebody signed up through the inviter's link (#406): it leads to their profile, where a
 * waiting request has „Přijmout žádost“ and „Odmítnout“ (#554) — the inviter sees who it is
 * before deciding. Without a request it offers no „add“: they decided (brief §4).
 */
const composeInviteJoinedMessage = (
  friendship: 'requested' | 'friends' | null,
  person: { id: string; name: string },
  frontendUrl: string,
): ComposedMessage => ({
  subject:
    friendship === 'requested'
      ? `${person.name} je na HobbyHubu díky tvé pozvánce a chce být v přátelích`
      : `${person.name} je na HobbyHubu díky tvé pozvánce`,
  email: {
    preview: inviteJoinedText(person.name, friendship),
    heading: 'Pozvánka zabrala',
    paragraphs: [
      inviteJoinedText(person.name, friendship),
      friendship === 'requested'
        ? 'Když žádost přijmeš, uvidíte navzájem, na které akce jdete.'
        : friendship === 'friends'
          ? 'Na profilu teď uvidíš, na které akce jde.'
          : 'Díky, že HobbyHub posíláš dál.',
      // a link that got around: the way to stop it (#406 review); no „ho“, „od něj“ about the
      // newcomer (DESIGN.md › Copy, review #564)
      friendship === 'friends'
        ? 'Neznáš toho člověka? Odeber tohoto člověka z přátel a v Můj profil › Pozvi kamaráda si vytvoř nový odkaz, starý tím přestane platit.'
        : friendship === 'requested'
          ? 'Neznáš toho člověka? Žádost nepřijímej a v Můj profil › Pozvi kamaráda si vytvoř nový odkaz, starý tím přestane platit.'
          : // „Teď ne“: no request waits, so nothing to turn down
            'Neznáš toho člověka? V Můj profil › Pozvi kamaráda si vytvoř nový odkaz, starý tím přestane platit.',
    ],
    details: [],
    quote: null,
    action: {
      label: friendship === 'requested' ? 'Zobrazit žádost' : 'Zobrazit profil',
      url: new URL(
        `/uzivatele/${encodeURIComponent(person.id)}`,
        frontendUrl,
      ).toString(),
    },
  },
});

/**
 * A request to join a group (#86): the admins get it with the applicant's
 * message and a link to the group's management, the applicant the decision
 * with a link to the group. The first line is the upozornění, word for word.
 */
export const composeGroupRequestMessage = (
  notification: GroupRequestNotification,
  group: NotifiedGroup,
  person: { name: string } | null,
  frontendUrl: string,
): ComposedMessage => {
  const name = quoted(group.name);
  const groupUrl = (tail = ''): string =>
    new URL(
      `/skupiny/${encodeURIComponent(group.id)}${tail}`,
      frontendUrl,
    ).toString();
  if (notification.type === 'group-join-request') {
    const who = person?.name ?? 'Někdo';
    return {
      subject: `Nová žádost o vstup: ${group.name}`,
      email: {
        preview: `${who} chce do skupiny ${name}.`,
        heading: 'Nová žádost o vstup do skupiny',
        paragraphs: [
          `${who} chce do skupiny ${name}. Žádost čeká na rozhodnutí správců.`,
        ],
        details: [],
        quote: notification.message
          ? { label: 'Zpráva k žádosti', text: notification.message }
          : null,
        action: { label: 'Vyřídit žádost', url: groupUrl('/sprava') },
      },
    };
  }
  if (notification.outcome === 'admin') {
    return {
      subject: `Jsi správce skupiny: ${group.name}`,
      email: {
        preview: `Jsi teď správce skupiny ${name}.`,
        heading: 'Jsi správce skupiny',
        paragraphs: [
          `Skupina ${name} je teď tvoje. Vyřizuješ žádosti o členství, píšeš členům a zakládáš akce skupiny; přešly na tebe i nadcházející akce, které skupina měla.`,
        ],
        details: [],
        quote: null,
        action: { label: 'Správa skupiny', url: groupUrl('/sprava') },
      },
    };
  }
  if (notification.outcome === 'ended') {
    return {
      subject: `Skupina skončila: ${group.name}`,
      email: {
        preview: `Skupina ${name} skončila, tvoje žádost o vstup se zrušila.`,
        heading: 'Skupina skončila',
        paragraphs: [
          `Skupina ${name} skončila, tvoje žádost o vstup se zrušila.`,
        ],
        details: [],
        quote: null,
        action: {
          label: 'Najít jinou skupinu',
          url: new URL('/skupiny', frontendUrl).toString(),
        },
      },
    };
  }
  return notification.outcome === 'approved'
    ? {
        subject: `Jsi ve skupině: ${group.name}`,
        email: {
          preview: `Tvoje žádost o vstup do skupiny ${name} byla schválena.`,
          heading: 'Jsi ve skupině',
          paragraphs: [
            `Tvoje žádost o vstup do skupiny ${name} byla schválena.`,
            'Teď uvidíš i akce, které jsou jen pro členy.',
          ],
          details: [],
          quote: null,
          action: { label: 'Stránka skupiny', url: groupUrl() },
        },
      }
    : {
        subject: `Žádost o vstup nebyla přijata: ${group.name}`,
        email: {
          preview: `Tvoje žádost o vstup do skupiny ${name} nebyla přijata.`,
          heading: 'Žádost nebyla přijata',
          paragraphs: [
            `Tvoje žádost o vstup do skupiny ${name} nebyla přijata.`,
          ],
          details: [],
          quote: null,
          action: { label: 'Stránka skupiny', url: groupUrl() },
        },
      };
};

/**
 * The group is no longer active (#463, Figma E-01 type 10): to its active
 * members. Its upcoming events are cancelled with it; who signed up for them
 * hears of that in the e-mail of each cancel. The first line is the
 * in-app text, word for word.
 */
export const composeGroupDeactivatedMessage = (
  group: NotifiedGroup,
  frontendUrl: string,
): ComposedMessage => ({
  subject: `Skupina už není aktivní: ${group.name}`,
  email: {
    preview: `Skupina ${quoted(group.name)} už není aktivní.`,
    heading: 'Skupina už není aktivní',
    paragraphs: [
      `Skupina ${quoted(group.name)} je deaktivovaná. Její nadcházející akce se ruší, proběhlé zůstanou v historii.`,
    ],
    details: [],
    quote: null,
    action: {
      label: 'Najít jinou skupinu',
      url: new URL('/skupiny', frontendUrl).toString(),
    },
  },
});

/**
 * What a removed or blocked user reads (#63), in the centre and as the e-mail's first line.
 * „Správa skupiny“, not „Správce“: the app doesn't know the admin's gender.
 */
export const groupMemberRemovedText = (
  notification: GroupMemberRemovedNotification,
  group: NotifiedGroup,
): string =>
  notification.outcome === 'blocked'
    ? `Správa skupiny ${quoted(group.name)} tě zablokovala. Akce skupiny už neuvidíš.`
    : `Správa skupiny tě odebrala ze skupiny ${quoted(group.name)}.`;

/**
 * An admin removed or blocked the user (#63, Figma E-01 types 16 and 17; decided 4. 12.: by e-mail too, always, no switch
 * turns it off – like the group's end, #463). The first line is the in-app text, word for
 * word. No word depends on the admin's or the user's gender: the app knows neither.
 */
export const composeGroupMemberRemovedMessage = (
  notification: GroupMemberRemovedNotification,
  group: NotifiedGroup,
  frontendUrl: string,
): ComposedMessage => {
  const first = groupMemberRemovedText(notification, group);
  if (notification.outcome === 'blocked') {
    return {
      subject: `Zablokování ve skupině: ${group.name}`,
      email: {
        preview: first,
        heading: 'Zablokování ve skupině',
        paragraphs: [
          first,
          // not everyone had any (an applicant mostly not): „případné“ (reviews #610)
          'Případné přihlášky na nadcházející akce skupiny se zrušily. Do skupiny se nemůžeš přidat ani požádat o členství.',
        ],
        details: [],
        quote: null,
        action: {
          label: 'Najít jinou skupinu',
          url: new URL('/skupiny', frontendUrl).toString(),
        },
      },
    };
  }
  return {
    subject: `Už nejsi ve skupině: ${group.name}`,
    email: {
      preview: first,
      heading: 'Už nejsi ve skupině',
      paragraphs: [
        first,
        // while recruiting is paused (#606) a request is refused, only an admin's invite gets one back (QA-A081)
        `Případné přihlášky na nadcházející akce skupiny jen pro členy se zrušily, přihlášky na veřejné akce zůstávají. ${
          group.recruitingPaused
            ? 'Skupina teď nové členy nepřijímá, vrátit se můžeš na pozvánku od správce, nebo až nábor zase otevře.'
            : 'Do skupiny se můžeš vrátit stejně jako kdokoli jiný.'
        }`,
      ],
      details: [],
      quote: null,
      action: {
        label: 'Stránka skupiny',
        url: new URL(
          `/skupiny/${encodeURIComponent(group.id)}`,
          frontendUrl,
        ).toString(),
      },
    },
  };
};

/**
 * „5 z 12“, or just „5“ without a maximum (PO 26. 11.). The people off the
 * app (#556) take places too: „8 z 12, z toho 3 mimo aplikaci“.
 */
function approvedOfMax(
  event: Headcount & { maxParticipants: number | null },
): string {
  const taken = takenPlaces(event);
  const count =
    event.maxParticipants === null
      ? String(taken)
      : `${taken} z ${event.maxParticipants}`;
  return event.offAppCount > 0
    ? `${count}, z toho ${event.offAppCount} mimo aplikaci`
    : count;
}

/**
 * The e-mail of a promoted event (#104) to someone it fits: why it came (their interest, near
 * their home), when and where, and the way to switch these off. No „reklama“, no pressure.
 */
export const composePromotionMessage = (
  event: { id: string; title: string; startsAt: Date; address: string },
  activityName: string,
  frontendUrl: string,
): ComposedMessage => ({
  subject: `Promovaná akce podle tvých zájmů kousek od tebe: ${event.title}`,
  email: {
    preview: `Promovaná akce podle tvých zájmů kousek od tebe: ${quoted(event.title)}, ${formatShortWhen(event.startsAt)}`,
    heading: 'Akce podle tvých zájmů',
    paragraphs: [
      `Kousek od tebe se chystá ${quoted(event.title)} (${activityName}), máš to v zájmech. Organizátor ji promuje lidem v okolí, kteří tuhle aktivitu dělají.`,
      'Takový e-mail ti pošleme nejvýš jednou za týden. Vypnout ho můžeš v nastavení e-mailů.',
    ],
    details: [
      { label: 'Termín', value: formatWhen(event.startsAt) },
      { label: 'Místo', value: event.address },
    ],
    quote: null,
    action: { label: 'Zobrazit akci', url: eventUrl(frontendUrl, event.id) },
  },
});
