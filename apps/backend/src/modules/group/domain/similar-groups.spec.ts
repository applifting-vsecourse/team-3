import {
  rankSimilarGroups,
  SIMILAR_GROUPS_SHOWN,
  type SimilarGroupCandidate,
  type SimilarGroupSource,
} from './similar-groups';

const praha = { lat: 50.08, lng: 14.43 };
const source: SimilarGroupSource = {
  id: 'self',
  activityId: 'a-beh',
  localityId: 'l-praha-8',
  place: praha,
};
const group = (
  id: string,
  localityId: string,
  place = praha,
  name = id,
): SimilarGroupCandidate => ({ id, name, localityId, place });

describe('rankSimilarGroups (#361)', () => {
  it('the same locality first, then the nearest locality', () => {
    const candidates = [
      group('brno', 'l-brno', { lat: 49.19, lng: 16.61 }),
      group('praha-3', 'l-praha-3', { lat: 50.08, lng: 14.46 }),
      group('praha-8', 'l-praha-8'),
      group('kladno', 'l-kladno', { lat: 50.14, lng: 14.1 }),
    ];

    expect(rankSimilarGroups(source, candidates)).toEqual([
      'praha-8',
      'praha-3',
      'kladno',
      'brno',
    ]);
  });

  it('equally far: by name in Czech order, Č before D, so the same page always shows the same', () => {
    const candidates = [
      group('1', 'l-praha-8', praha, 'Dobrovolníci'),
      group('2', 'l-praha-8', praha, 'Čtvrtečníci'),
      group('3', 'l-praha-8', praha, 'Cvičíme'),
    ];

    expect(rankSimilarGroups(source, candidates)).toEqual(['3', '2', '1']);
  });

  it('never the group itself', () => {
    expect(
      rankSimilarGroups(source, [
        group('self', 'l-praha-8'),
        group('jina', 'l-praha-8'),
      ]),
    ).toEqual(['jina']);
  });

  it('at most four, and none when there is no other group', () => {
    const many = Array.from({ length: 7 }, (_, index) =>
      group(`g${index}`, 'l-praha-8'),
    );

    expect(SIMILAR_GROUPS_SHOWN).toBe(4);
    expect(rankSimilarGroups(source, many)).toHaveLength(4);
    expect(rankSimilarGroups(source, [group('self', 'l-praha-8')])).toEqual([]);
    expect(rankSimilarGroups(source, [])).toEqual([]);
  });
});
