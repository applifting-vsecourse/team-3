import { orderGroupsByName } from '@/modules/group/domain/group';
import { distanceKm, type LatLng } from '@/shared/geo/distance';

/** At most this many „Podobné skupiny“ on a group's page (#361). */
export const SIMILAR_GROUPS_SHOWN = 4;

/** What „similar“ is measured against: the group whose page is open. */
export type SimilarGroupSource = {
  id: string;
  activityId: string;
  localityId: string;
  /** The centre of its locality: a group has no place of its own. */
  place: LatLng;
};

/** A candidate as the repository finds it: a group of the same activity. */
export type SimilarGroupCandidate = {
  id: string;
  name: string;
  localityId: string;
  place: LatLng;
};

/**
 * „Podobné skupiny“ (#361): the groups of the same activity, those from the same locality first, the
 * rest by how far their locality is from this group's; equally far by name in Czech order. Never
 * the group itself. The repository has already left out deactivated groups and those that paused
 * recruiting (the catalog's rule). Returns the ids, at most `limit`.
 */
export function rankSimilarGroups(
  source: SimilarGroupSource,
  candidates: readonly SimilarGroupCandidate[],
  limit: number = SIMILAR_GROUPS_SHOWN,
): string[] {
  const ranked = candidates
    .filter((group) => group.id !== source.id)
    .map((group) => ({
      id: group.id,
      name: group.name,
      isSameLocality: group.localityId === source.localityId,
      km: distanceKm(source.place, group.place),
    }));
  const byName = orderGroupsByName(ranked);
  return byName
    .sort(
      (a, b) =>
        Number(b.isSameLocality) - Number(a.isSameLocality) || a.km - b.km,
    )
    .slice(0, limit)
    .map((group) => group.id);
}
