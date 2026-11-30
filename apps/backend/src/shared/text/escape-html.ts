/**
 * Text and attribute values for a hand-written HTML page (the link previews, #475, #511): the
 * five characters that can end a text or a quoted attribute.
 */
export const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
