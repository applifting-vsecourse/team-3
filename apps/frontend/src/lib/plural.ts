/** The Czech form after a number: „1 akce“, „2 akce“ (only 2, 3 and 4), „5 akcí“ and „21 akcí“. */
export const plural = (count: number, one: string, few: string, many: string): string =>
  count === 1 ? one : count >= 2 && count <= 4 ? few : many
