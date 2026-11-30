import { foldText } from '@/modules/event/domain/event-search';

/** What a group is found by on /skupiny (#535): its name and its description. */
export type SearchableGroup = { name: string; description: string | null };

/**
 * Whether the group matches the search (#535, PO-10), as an event does on
 * /akce (#57): every word of the query is somewhere in the name or the
 * description, ignoring case and diacritics, so „vinohrady“ finds „Volejbal
 * Sokol Vinohrady“. An empty query matches everything.
 */
export function matchesGroupSearch(
  group: SearchableGroup,
  query: string,
): boolean {
  const words = foldText(query).split(' ').filter(Boolean);
  if (words.length === 0) return true;
  const haystack = [group.name, group.description ?? '']
    .map(foldText)
    .join(' | ');
  return words.every((word) => haystack.includes(word));
}
