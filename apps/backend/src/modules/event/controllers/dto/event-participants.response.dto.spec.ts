import { EventParticipantsResponseDto } from './event-participants.response.dto';

// #346: a viewer close to nobody: names by the nickname alone
const NOBODY: ReadonlySet<string> = new Set();

describe('EventParticipantsResponseDto.fromDomain', () => {
  it('sends only the id and the names of each participant, in order', () => {
    const withMore = {
      id: 'u2',
      name: 'Jana Malá',
      nickname: 'Jana',
      email: 'jana@example.com',
    };

    expect(
      EventParticipantsResponseDto.fromDomain(
        {
          participants: [
            withMore,
            { id: 'u3', name: 'Tomáš Dvořák', nickname: 'Tom' },
          ],
          requests: [],
        },
        new Set(['u2']),
      ).participants,
    ).toEqual([
      { id: 'u2', nickname: 'Jana', fullName: 'Jana Malá' },
      // #346: the full name only to whom the person is close
      { id: 'u3', nickname: 'Tom', fullName: null },
    ]);
  });

  it('sends a request with its id, names, when it was sent and its message, nothing more (#53, #175)', () => {
    const request = {
      id: 'u4',
      name: 'Jakub Král',
      nickname: 'Kuba',
      requestedAt: new Date('2026-10-24T10:00:00.000Z'),
      message: 'Ahoj, hraju rád.',
      email: 'jakub@example.com',
    };

    expect(
      EventParticipantsResponseDto.fromDomain(
        { participants: [], requests: [request] },
        NOBODY,
      ).requests,
    ).toEqual([
      {
        id: 'u4',
        nickname: 'Kuba',
        fullName: null,
        requestedAt: '2026-10-24T10:00:00.000Z',
        message: 'Ahoj, hraju rád.',
      },
    ]);
  });
});
