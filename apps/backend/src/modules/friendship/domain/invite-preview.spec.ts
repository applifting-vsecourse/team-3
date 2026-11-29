import {
  firstNameOf,
  invitePreviewHtml,
  invitePreviewTitle,
} from './invite-preview';

const CODE = 'q3Zr1hXkE0bLw9yT2vNcAa';
const urls = { frontendUrl: 'https://hobbyhub.test' };

const metaOf = (html: string, property: string): string | undefined =>
  new RegExp(`<meta (?:property|name)="${property}" content="([^"]*)" />`).exec(
    html,
  )?.[1];

describe('invite link preview (#475)', () => {
  it('names only the first name', () => {
    const html = invitePreviewHtml({
      ...urls,
      code: CODE,
      inviterName: '  Petra   Nová ',
    });

    expect(metaOf(html, 'og:title')).toBe('Petra tě zve na HobbyHub');
    expect(metaOf(html, 'twitter:title')).toBe('Petra tě zve na HobbyHub');
    expect(html).not.toContain('Nová');
  });

  it('cuts a long first name to 30 characters', () => {
    expect(firstNameOf('Á'.repeat(40))).toBe('Á'.repeat(30));
  });

  it('escapes the name, and the page has no script', () => {
    const html = invitePreviewHtml({
      ...urls,
      code: CODE,
      inviterName: '<script>alert("x")</script>',
    });

    expect(html).not.toMatch(/<script/i);
    expect(metaOf(html, 'og:title')).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; tě zve na HobbyHub',
    );
  });

  it('a name that breaks out of the attribute stays inside it', () => {
    const html = invitePreviewHtml({
      ...urls,
      code: CODE,
      inviterName: `"/><img src=x onerror=alert(1)>`,
    });

    expect(html).not.toContain('<img');
    expect(html).not.toMatch(/content=""\//);
  });

  it('a code that leads to no one gets the generic title', () => {
    const html = invitePreviewHtml({ ...urls, code: CODE, inviterName: null });

    expect(metaOf(html, 'og:title')).toBe('Pozvánka na HobbyHub');
    expect(invitePreviewTitle('   ')).toBe('Pozvánka na HobbyHub');
  });

  it('has the description and an absolute image', () => {
    const html = invitePreviewHtml({
      frontendUrl: 'https://app.test',
      code: CODE,
      inviterName: 'Petra',
    });

    expect(metaOf(html, 'og:description')).toBe(
      'Najdi akce a lidi na koníčky ve svém okolí.',
    );
    expect(metaOf(html, 'og:image')).toBe('https://app.test/og-hobbyhub.png');
    expect(metaOf(html, 'og:image:width')).toBe('1200');
    expect(metaOf(html, 'og:image:height')).toBe('630');
    expect(metaOf(html, 'twitter:card')).toBe('summary_large_image');
  });

  it('og:url is the invite link itself, not the API preview (review #478)', () => {
    const html = invitePreviewHtml({
      frontendUrl: 'https://app.test',
      code: CODE,
      inviterName: 'Petra',
    });

    // a crawler that follows it gets this page again, with the same og:url: the chain ends
    expect(metaOf(html, 'og:url')).toBe(`https://app.test/pozvanka/${CODE}`);
    expect(html).not.toContain('/api/');
  });

  it('a person goes on to the invite with z=nahled, which nginx never sends back here (review #478)', () => {
    const html = invitePreviewHtml({
      ...urls,
      code: CODE,
      inviterName: 'Petra',
    });

    expect(html).toContain(
      `<meta http-equiv="refresh" content="0;url=https://hobbyhub.test/pozvanka/${CODE}?z=nahled" />`,
    );
    expect(html).toContain(
      `<a href="https://hobbyhub.test/pozvanka/${CODE}?z=nahled">Pokračovat na HobbyHub</a>`,
    );
  });

  it('a malformed code never goes back into the page', () => {
    const html = invitePreviewHtml({
      ...urls,
      code: '"><script>x</script>',
      inviterName: 'Petra',
    });

    expect(html).not.toMatch(/<script/i);
    expect(metaOf(html, 'og:title')).toBe('Pozvánka na HobbyHub');
    expect(html).toContain('content="0;url=https://hobbyhub.test/"');
  });
});
