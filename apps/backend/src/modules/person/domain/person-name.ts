/**
 * #346: how another person appears in the API. Everyone sees the nickname;
 * the full name (first name and surname, `User.name`) only whoever is close
 * to the person (`closePeopleWhere`): they themselves, their friends, who
 * manages an event they applied to and an admin of a group they are in.
 */
export type PersonName = {
  nickname: string;
  /** Null for whoever isn't close to the person. */
  fullName: string | null;
};

/** Another person in a response: who they are and how the viewer may name them. */
export type Person = { id: string } & PersonName;

/** What a select of a person needs for PersonName, next to its `id`. */
export const personNameSelect = { nickname: true, name: true } as const;

export type PersonNameRow = { id: string; nickname: string; name: string };

/** A person with their id, as `personName` names them. */
export function toPerson(
  person: PersonNameRow,
  close: ReadonlySet<string>,
): Person {
  return { id: person.id, ...personName(person, close) };
}

/** The nickname, and the full name only for a person in `close`. */
export function personName(
  person: PersonNameRow,
  close: ReadonlySet<string>,
): PersonName {
  return {
    nickname: person.nickname,
    fullName: close.has(person.id) ? person.name : null,
  };
}

/** #346: the ids of the people in a response, for one `closeTo` over all of them. */
export function peopleIds(
  ...groups: ({ id: string } | null | undefined)[][]
): string[] {
  return groups.flat().flatMap((person) => (person ? [person.id] : []));
}
