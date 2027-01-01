import { pragueDayOf } from '@/modules/event/domain/prague-day';
import { InAppType } from './in-app';
import { joinSentences, readSentence, TextPart, withoutName } from './sentence';

type Row = {
  type: InAppType;
  targetId: string;
  /** Whom the text names, when it leads elsewhere. */
  actorId: string | null;
  text: string;
  createdAt: Date;
};

/** Upozornění shown as one row, the newest first. */
export type Merged<T extends Row> = {
  rows: [T, ...T[]];
  /** Whom the newest names, for the picture beside the row. */
  name: string | null;
  parts: TextPart[];
};

/**
 * Puts together the upozornění that say the same on one Prague day: of one kind, about one
 * event or group, in the same words but for the person (#794). Ten sign-ups are then one row,
 * while two messages with different subjects stay two. `rows` come newest first, so do the
 * results, by their newest.
 */
export function mergeSimilar<T extends Row>(rows: T[]): Merged<T>[] {
  const groups = new Map<
    string,
    { rows: [T, ...T[]]; sentences: Parameters<typeof joinSentences>[0] }
  >();
  for (const row of rows) {
    const sentence = {
      ...readSentence(row.type, row.text),
      personId: row.actorId,
    };
    const key = JSON.stringify([
      row.type,
      row.targetId,
      pragueDayOf(row.createdAt),
      withoutName(sentence),
    ]);
    const group = groups.get(key);
    if (group) {
      group.rows.push(row);
      group.sentences.push(sentence);
    } else {
      groups.set(key, { rows: [row], sentences: [sentence] });
    }
  }
  return [...groups.values()].map(({ rows: same, sentences }) => ({
    rows: same,
    name: sentences[0].name,
    parts: joinSentences(sentences),
  }));
}
