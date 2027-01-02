/**
 * Czech „z“ or „ze“ before a number, by how it is read: „ze 2“ (dvou), „ze 3“ (tří), „ze 4“,
 * „ze 6“ (šesti), „ze 7“, „ze 16“, „ze 30“, „ze 60“…, but „z 5“, „z 8“, „z 12“, „z 20“.
 */
export const zOrZe = (count: number): string => {
  if (count >= 100) return "ze"
  // from 20 up the tens are read first: „ze třiceti“, „ze šedesáti“, but „z dvaceti“
  const isZe =
    count >= 20
      ? [3, 4, 6, 7].includes(Math.floor(count / 10))
      : [2, 3, 4, 6, 7, 13, 14, 16, 17].includes(count)
  return isZe ? "ze" : "z"
}
