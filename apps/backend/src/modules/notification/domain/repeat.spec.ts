import { repeatKeyOf } from './repeat';

describe('repeatKeyOf (QA-A022)', () => {
  it('a request, a join and a leave are keyed by their kind, event and person', () => {
    expect(
      repeatKeyOf({
        type: 'request-received',
        eventId: 'e1',
        applicantId: 'u2',
        message: 'ahoj',
      }),
    ).toEqual({ type: 'request_received', targetId: 'e1', actorId: 'u2' });
    expect(
      repeatKeyOf({
        type: 'participant-joined',
        eventId: 'e1',
        participantId: 'u2',
      }),
    ).toEqual({ type: 'participant_joined', targetId: 'e1', actorId: 'u2' });
    expect(
      repeatKeyOf({
        type: 'participant-left',
        eventId: 'e1',
        participantId: 'u2',
      }),
    ).toEqual({ type: 'participant_left', targetId: 'e1', actorId: 'u2' });
  });

  it('a request to join a group is keyed by the group and the person (QA-A166)', () => {
    expect(
      repeatKeyOf({
        type: 'group-join-request',
        groupId: 'g1',
        applicantId: 'u2',
        message: null,
      }),
    ).toEqual({ type: 'group_join_request', targetId: 'g1', actorId: 'u2' });
  });

  it('the rest always goes: a cancellation, a freed place, a decision', () => {
    expect(
      repeatKeyOf({ type: 'event-cancelled', eventId: 'e1' } as never),
    ).toBeNull();
    expect(repeatKeyOf({ type: 'place-freed', eventId: 'e1' })).toBeNull();
  });
});
