import { computeCapacity } from '@/modules/event/domain/capacity';
import { EventDetailView } from '@/modules/event/domain/event';
import { EventDetailResponseDto } from './event-detail.response.dto';

// #346: a viewer close to nobody: names by the nickname alone
const NOBODY: ReadonlySet<string> = new Set();

const aView = (overrides: Partial<EventDetailView> = {}): EventDetailView => ({
  id: 'e1',
  title: 'Deskovky po práci',
  summary: null,
  distanceKm: null,
  startsAt: new Date('2026-10-24T16:00:00.000Z'),
  endsAt: null,
  address: 'Herna Karlín, Křižíkova 52, Praha 8',
  lat: 50.0928,
  lng: 14.4508,
  activity: {
    id: 'a1',
    slug: 'deskove-hry',
    name: 'Deskové hry',
    keywords: ['deskovky'],
    category: { id: 'c1', slug: 'hry', name: 'Hry', icon: 'dice' },
  },
  locality: { id: 'l1', slug: 'praha-8', name: 'Praha 8' },
  organizer: { id: 'u1', name: 'Petra', nickname: 'Petra' },
  group: null,
  minParticipants: 3,
  maxParticipants: 6,
  capacity: computeCapacity(
    { minParticipants: 3, maxParticipants: 6, offAppCount: 0 },
    2,
  ),
  isPromoted: false,
  imageKey: null,
  description: null,
  approvalMode: 'approval',
  emailOnJoin: true,
  visibility: 'private',
  status: 'published',
  cancelReason: null,
  priceCzk: null,
  level: null,
  whatToBring: null,
  participants: null,
  myParticipation: null,
  isOnWaitlist: false,
  viewerSignedIn: false,
  canManage: false,
  canEdit: false,
  canModerate: false,
  hasNotifiedPast: false,
  hiddenReason: null,
  hiddenWithGroup: false,
  saved: false,
  ...overrides,
});

describe('EventDetailResponseDto.fromDomain', () => {
  it('passes on the e-mail for each sign-up as the service decided it (#86)', () => {
    expect(
      EventDetailResponseDto.fromDomain(aView({ emailOnJoin: null }), NOBODY)
        .emailOnJoin,
    ).toBeNull();
    expect(
      EventDetailResponseDto.fromDomain(aView({ emailOnJoin: true }), NOBODY)
        .emailOnJoin,
    ).toBe(true);
  });

  it('keeps a visitor at the count: participants stay null', () => {
    const dto = EventDetailResponseDto.fromDomain(aView(), NOBODY);

    expect(dto.participants).toBeNull();
    expect(dto.approvedCount).toBe(2);
    expect(dto.missingToMin).toBe(1);
    expect(dto.approvalMode).toBe('approval');
  });

  it('passes the names on for a signed-in viewer, the full name only of the close (#346)', () => {
    const participants = [
      { id: 'u2', name: 'Jana Malá', nickname: 'Jana' },
      { id: 'u3', name: 'Tomáš Dvořák', nickname: 'Tom' },
    ];

    expect(
      EventDetailResponseDto.fromDomain(
        aView({ participants }),
        new Set(['u2']),
      ).participants,
    ).toEqual([
      { id: 'u2', nickname: 'Jana', fullName: 'Jana Malá' },
      { id: 'u3', nickname: 'Tom', fullName: null },
    ]);
  });

  it('says whether the API saw a signed-in viewer (#174)', () => {
    expect(
      EventDetailResponseDto.fromDomain(aView(), NOBODY).viewerSignedIn,
    ).toBe(false);
    expect(
      EventDetailResponseDto.fromDomain(aView({ viewerSignedIn: true }), NOBODY)
        .viewerSignedIn,
    ).toBe(true);
  });

  it('passes on whether the viewer saved the event (PO-07, #546)', () => {
    expect(EventDetailResponseDto.fromDomain(aView(), NOBODY).saved).toBe(
      false,
    );
    expect(
      EventDetailResponseDto.fromDomain(aView({ saved: true }), NOBODY).saved,
    ).toBe(true);
  });

  it('says whether the viewer manages the event (B-055)', () => {
    expect(EventDetailResponseDto.fromDomain(aView(), NOBODY).canManage).toBe(
      false,
    );
    expect(
      EventDetailResponseDto.fromDomain(aView({ canManage: true }), NOBODY)
        .canManage,
    ).toBe(true);
  });

  it('sends the visibility: the detail of a group event says who sees it (A-05g)', () => {
    expect(
      EventDetailResponseDto.fromDomain(
        aView({ visibility: 'members' }),
        NOBODY,
      ).visibility,
    ).toBe('members');
  });

  it('says what the superadmin may do (#308)', () => {
    const dto = EventDetailResponseDto.fromDomain(
      aView({ canEdit: true, canModerate: true }),
      NOBODY,
    );
    expect(dto.canEdit).toBe(true);
    expect(dto.canModerate).toBe(true);
  });

  it('passes a hidden event on: only the superadmin gets it (#308)', () => {
    expect(
      EventDetailResponseDto.fromDomain(aView({ status: 'hidden' }), NOBODY)
        .status,
    ).toBe('hidden');
  });

  it('passes the practical facts on as stored: free is 0, unknown stays null (#543)', () => {
    expect(
      EventDetailResponseDto.fromDomain(
        aView({ priceCzk: 0, level: 'beginner', whatToBring: 'Pití' }),
        NOBODY,
      ),
    ).toMatchObject({ priceCzk: 0, level: 'beginner', whatToBring: 'Pití' });
    expect(EventDetailResponseDto.fromDomain(aView(), NOBODY)).toMatchObject({
      priceCzk: null,
      level: null,
      whatToBring: null,
    });
  });

  it('refuses a deleted event, which must have been 404', () => {
    expect(() =>
      EventDetailResponseDto.fromDomain(aView({ status: 'deleted' }), NOBODY),
    ).toThrow();
  });

  it('until when it is topped and promoted, null when the event carries neither', () => {
    const promotedUntil = new Date('2026-10-24T16:00:00.000Z');
    const recommendedUntil = new Date('2026-10-23T16:30:00.000Z');
    expect(
      EventDetailResponseDto.fromDomain(
        aView({
          promotedUntil,
          recommendedUntil,
          hasPromotionReachedPeople: true,
        }),
        NOBODY,
      ),
    ).toMatchObject({
      promotedUntil,
      recommendedUntil,
      hasPromotionReachedPeople: true,
    });
    expect(EventDetailResponseDto.fromDomain(aView(), NOBODY)).toMatchObject({
      promotedUntil: null,
      recommendedUntil: null,
      hasPromotionReachedPeople: false,
    });
  });
});
