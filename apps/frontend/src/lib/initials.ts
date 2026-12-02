// A letter with its accent, also typed apart (the input is NFC-joined first)
const LETTER = /\p{L}\p{M}*/u

/** The first letter of a word, wherever in it, or null for one without letters. */
const firstLetter = (word: string): string | null => (LETTER.exec(word))?.[0] ?? null

/**
 * Up to two capital initials for an avatar: "Petra Nováková" → "PN", a nickname "Petra N." →
 * "PN". The words that start with a letter count; words that don't ("(Delete" in "Admin (Delete
 * in Prod)", "92" in "92 Kuba") are left out. A nickname may start with a digit or an underscore
 * (#346: "_kuba", "92kuba"): with no word starting with a letter, the first letter anywhere.
 */
export const initials = (name: string): string => {
  const words = name.normalize("NFC").split(/\s+/u).filter(Boolean)
  const starting = words.filter((word) => LETTER.test(word[0] ?? ""))
  const letters = starting.length
    ? starting.map((word) => firstLetter(word) ?? "")
    : [firstLetter(name.normalize("NFC")) ?? ""]
  return letters.slice(0, 2).join("").toLocaleUpperCase("cs")
}
