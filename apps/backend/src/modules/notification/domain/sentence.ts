import { InAppType } from './in-app';

/** A piece of an upozornění's sentence; the pieces in order are the whole text. */
export type TextPart = { text: string; isStrong: boolean };

/** What a stored text says, taken apart: who, about what, and the words between. */
type Sentence = {
  /** Whom it names, as the recipient may see them (#346); null for a sentence about a thing. */
  name: string | null;
  parts: TextPart[];
  template: Template | null;
};

/**
 * A sentence as `in-app.ts` composes it. The pattern captures all of it: a person, the words,
 * the title, the rest; or the words, the title, the rest.
 */
type Template = {
  pattern: RegExp;
  hasPerson?: boolean;
  /** The words around the title when several people did the same: „… jdou na akci „X“.“ */
  plural?: readonly [between: string, end: string];
  /** The end when the same thing happened several times and nobody is named. */
  counted?: (count: number) => string;
};

/** A title is in quotes and the only thing in them, so the last quote is its end. */
const ABOUT_ONE: Template = { pattern: /^([^„]*„)(.+)(“[\s\S]*)$/ };

/**
 * The texts are stored whole, so a renamed event or group keeps the name it was sent with and
 * can't be looked up in them. What is bold is read from the sentence itself instead, by the
 * same words that composed it; `sentence.spec.ts` keeps the two together.
 */
const TEMPLATES: Record<InAppType, Template[]> = {
  request_received: [
    {
      pattern: /^(.+?)( se chce zúčastnit akce „)(.+)(“\.)$/,
      hasPerson: true,
      plural: [' se chtějí zúčastnit akce „', '“.'],
    },
  ],
  participant_joined: [
    {
      pattern: /^(.+?)( jde na akci „)(.+)(“\.)$/,
      hasPerson: true,
      plural: [' jdou na akci „', '“.'],
    },
  ],
  participant_left: [
    {
      pattern: /^(.+?)( už na akci „)(.+)(“ nejde\.)$/,
      hasPerson: true,
      plural: [' už na akci „', '“ nejdou.'],
    },
    {
      pattern:
        /^(.+?)(: přihlášku na akci „)(.+)(“ odebrala správa skupiny\.)$/,
      hasPerson: true,
      plural: [': přihlášky na akci „', '“ odebrala správa skupiny.'],
    },
  ],
  participant_removed: [ABOUT_ONE],
  request_approved: [ABOUT_ONE],
  request_rejected: [ABOUT_ONE],
  request_expired: [ABOUT_ONE],
  event_changed: [ABOUT_ONE],
  event_cancelled: [ABOUT_ONE],
  event_hidden: [ABOUT_ONE],
  // the reason is the team's own words, quotes included
  event_hidden_organizer: [
    { pattern: /^(Akce „)(.+?)(“ je skrytá správou HobbyHubu\.[\s\S]*)$/ },
  ],
  // the subject after the title may have quotes of its own
  event_message: [{ pattern: /^(Nová zpráva k akci „)(.+?)(“: [\s\S]*)$/ }],
  group_announcement: [
    { pattern: /^(Nové oznámení ve skupině „)(.+?)(“: [\s\S]*)$/ },
  ],
  group_join_request: [
    {
      pattern: /^(.+?)( chce do skupiny „)(.+)(“\.)$/,
      hasPerson: true,
      plural: [' chtějí do skupiny „', '“.'],
    },
  ],
  group_request_approved: [ABOUT_ONE],
  group_request_rejected: [ABOUT_ONE],
  group_admin_granted: [ABOUT_ONE],
  group_deactivated: [ABOUT_ONE],
  group_member_removed: [ABOUT_ONE],
  group_member_blocked: [ABOUT_ONE],
  group_invite_joined: [
    {
      pattern: /^(.+?)( je nově ve skupině „)(.+)(“ přes pozvánku\.)$/,
      hasPerson: true,
      plural: [' jsou nově ve skupině „', '“ přes pozvánku.'],
    },
  ],
  friend_request: [
    { pattern: /^(.+)( ti posílá žádost o přátelství\.)$/, hasPerson: true },
  ],
  friend_accepted: [
    { pattern: /^(.+)( a ty jste teď přátelé\.)$/, hasPerson: true },
  ],
  friend_invite_joined: [
    { pattern: /^(.+?)( je nově na HobbyHubu .*)$/, hasPerson: true },
  ],
  friend_invite_joined_request: [
    { pattern: /^(.+?)( je nově na HobbyHubu .*)$/, hasPerson: true },
  ],
  event_rated: [{ ...ABOUT_ONE, counted: ratings }],
  participant_rated: [ABOUT_ONE],
  place_freed: [ABOUT_ONE],
  place_assigned: [ABOUT_ONE],
  // the reminders have the title without quotes: after the participant's comes only the place, so the
  // last „ · “ ends it; after the organizer's the time
  participant_reminder: [{ pattern: /^(\S+ v \d+:\d+: )(.+)( · [^·]*)$/ }],
  organizer_reminder: [
    { pattern: /^(\S+ pořádáš: )(.+?)( · v \d+:\d+[\s\S]*)$/ },
    { pattern: /^(Do minima chybí [^:]+: )(.+?)( · v \d+:\d+[\s\S]*)$/ },
  ],
  event_promoted: [{ pattern: /^(Promovaná akce [^„]*„)(.+)(“, [\s\S]*)$/ }],
  event_repeated: [
    {
      pattern: /^(.+?)( pořádá další termín akce „)(.+)(“, .*)$/,
      hasPerson: true,
    },
  ],
};

function ratings(count: number): string {
  return count < 5
    ? `“ má ${count} nová hodnocení.`
    : `“ má ${count} nových hodnocení.`;
}

/** The composers' word for a person who is gone: nobody to show. */
const NOBODY = 'Někdo';

const strong = (text: string): TextPart => ({ text, isStrong: true });
const plain = (text: string): TextPart => ({ text, isStrong: false });

/** The sentence taken apart; one it doesn't know stays whole, with nothing bold. */
export function readSentence(type: InAppType, text: string): Sentence {
  // a type newer than this list would have none
  for (const template of TEMPLATES[type] ?? []) {
    const pieces = template.pattern.exec(text)?.slice(1);
    if (!pieces) continue;
    const name = template.hasPerson ? pieces[0] : null;
    const isNobody = name === NOBODY;
    return {
      name: isNobody ? null : name,
      parts: pieces.map((piece, i) => ({
        text: piece,
        // the bold and the plain take turns, the person is the first
        isStrong:
          i % 2 === (template.hasPerson ? 0 : 1) && !(i === 0 && isNobody),
      })),
      template,
    };
  }
  return { name: null, parts: [plain(text)], template: null };
}

/** The sentence without the person: upozornění that differ only in who it was say the same. */
export function withoutName({ parts, template }: Sentence): string {
  return parts
    .slice(template?.hasPerson ? 1 : 0)
    .map(({ text }) => text)
    .join('');
}

/**
 * One sentence for several upozornění that say the same, newest first: „Martin Dvořák a další 2
 * jdou na akci …“, for two people both names. Someone who did it twice counts once.
 */
export function joinSentences(
  sentences: (Sentence & { personId: string | null })[],
): TextPart[] {
  const { template, parts } = sentences[0];
  if (sentences.length > 1 && template?.counted) {
    return [parts[0], parts[1], plain(template.counted(sentences.length))];
  }
  if (!template?.plural) return parts;
  const names = [
    // by the person, as two of them can have the same name; the newest first
    ...new Map(
      [...sentences]
        .reverse()
        .map(({ personId, parts: [who] }) => [personId ?? who.text, who.text]),
    ).values(),
  ].reverse();
  if (names.length === 1) return parts;
  const others = names.length - 1;
  const people =
    others === 1
      ? [strong(names[0]), plain(' a '), strong(names[1])]
      : [strong(`${names[0]} a ${others < 5 ? 'další' : 'dalších'} ${others}`)];
  const [between, end] = template.plural;
  return [...people, plain(between), parts[2], plain(end)];
}
