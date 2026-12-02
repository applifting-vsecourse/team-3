import {
  personName,
  type PersonName,
  type PersonNameRow,
} from '@/modules/person/domain/person-name';
import { PersonRepository } from '@/modules/person/repositories/person.repository';
import { Injectable } from '@nestjs/common';

/**
 * #346: who sees a person's full name. Every response with other people in it
 * asks here once for all of them, and sends `fullName` only for those close.
 */
@Injectable()
export class PersonNameService {
  constructor(private readonly repository: PersonRepository) {}

  /**
   * Which of `ids` the viewer sees with their full name: themselves and the
   * people close to them. A visitor (null) sees nobody's, and nothing is
   * looked up for them or for a list of only the viewer.
   */
  async closeTo(
    viewerId: string | null | undefined,
    ids: Iterable<string>,
  ): Promise<ReadonlySet<string>> {
    if (!viewerId) return new Set();
    const others = [...new Set(ids)].filter((id) => id !== viewerId);
    const close =
      others.length > 0
        ? await this.repository.closeAmong(viewerId, others)
        : new Set<string>();
    close.add(viewerId);
    return close;
  }

  /** The names of `people` as the viewer sees them, in their order. */
  async namesFor(
    viewerId: string | null | undefined,
    people: PersonNameRow[],
  ): Promise<PersonName[]> {
    const close = await this.closeTo(
      viewerId,
      people.map(({ id }) => id),
    );
    return people.map((person) => personName(person, close));
  }
}
