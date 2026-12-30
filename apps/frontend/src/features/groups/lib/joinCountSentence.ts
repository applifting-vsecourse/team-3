/** „Do skupiny se přidají 2 lidé.“ with the Czech plural (review #704). */
export const joinCountSentence = (count: number): string =>
  count === 1
    ? "Do skupiny se přidá 1 člověk."
    : count >= 2 && count <= 4
      ? `Do skupiny se přidají ${count} lidé.`
      : `Do skupiny se přidá ${count} lidí.`
