import type { GroupDetail } from '@/modules/group/domain/group';
import { GroupDetailResponseDto, GroupResponseDto } from './group.response.dto';

const group: GroupDetail = {
  id: 'g1',
  name: 'Deskovky Vinohrady',
  type: 'public',
  activity: {
    id: 'a1',
    slug: 'deskove-hry',
    name: 'Deskové hry',
    category: { id: 'c1', slug: 'hry', name: 'Hry', icon: 'dices' },
  },
  locality: { id: 'l1', slug: 'praha-2', name: 'Praha 2' },
  memberCount: 3,
  imageKey: null,
  recruitingPaused: false,
  description: null,
  status: 'active',
  admins: [{ id: 'u1', name: 'Petra Nováková', nickname: 'Petra N.' }],
  viewerMembership: null,
};

describe('GroupDetailResponseDto.fromDetail', () => {
  it('never answers a group page by the card’s fromDomain, which would drop the admins (#346)', () => {
    expect(() => GroupDetailResponseDto.fromDomain()).toThrow(/fromDetail/);
  });

  it("sends each admin's user id and names, for a link to the public profile (#289), the full name only to the close (#346)", () => {
    const withMore = {
      id: 'u2',
      name: 'Jakub Král',
      nickname: 'Kuba',
      email: 'jakub@example.com',
    };

    expect(
      GroupDetailResponseDto.fromDetail(
        { ...group, admins: [...group.admins, withMore] },
        new Set(['u2']),
        { average: null, count: 0 },
      ).admins,
    ).toEqual([
      { id: 'u1', nickname: 'Petra N.', fullName: null },
      { id: 'u2', nickname: 'Kuba', fullName: 'Jakub Král' },
    ]);
  });

  it("carries the group's rating with its count (#98)", () => {
    expect(
      GroupDetailResponseDto.fromDetail(group, new Set(), {
        average: 4.6,
        count: 11,
      }).rating,
    ).toEqual({ average: 4.6, count: 11 });
  });
});

describe('GroupResponseDto.fromDomain (QA-05)', () => {
  it('a visitor: no membership', () => {
    expect(
      GroupResponseDto.fromDomain({ ...group, viewerMembership: undefined })
        .viewerMembership,
    ).toBeNull();
  });

  it("sends the viewer's own membership on a list card", () => {
    expect(
      GroupResponseDto.fromDomain({
        ...group,
        viewerMembership: { role: 'member', status: 'active' },
      }).viewerMembership,
    ).toEqual({ role: 'member', status: 'active' });
  });
});
