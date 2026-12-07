import {
  GROUP_INVITE_PREVIEW_GENERIC_TITLE,
  groupInvitePreviewDescription,
  groupInvitePreviewHtml,
  groupPagePreviewDescription,
  groupPagePreviewHtml,
  type GroupInvitePreviewFacts,
} from './invite-preview';

const CODE = 'q3Zr1hXkE0bLw9yT2vNcAa';
const frontendUrl = 'https://hobbyhub.test';
const group: GroupInvitePreviewFacts = {
  name: 'Florbal <Praha 9>',
  activity: {
    id: 'a1',
    slug: 'florbal',
    name: 'Florbal',
    category: { id: 'c1', slug: 'tymove', name: 'Týmové sporty', icon: 'ball' },
  },
  locality: { id: 'l1', slug: 'praha-9', name: 'Praha 9' },
  memberCount: 5,
  imageKey: null,
};

describe('group invite preview (#352)', () => {
  it('a personal invite by e-mail promises only the account it came to (QA-A076)', () => {
    const html = groupInvitePreviewHtml({
      code: CODE,
      group,
      kind: 'email',
      frontendUrl,
    });

    expect(html).toContain(
      'Florbal · Praha 9 · 5 členů. Osobní pozvánka, platí pro účet s e-mailem, na který přišla.',
    );
    expect(html).not.toContain('bez schvalování');
  });

  it('names the group, escaped, and says joining needs no approval', () => {
    const html = groupInvitePreviewHtml({ code: CODE, group, frontendUrl });

    expect(html).toContain(
      '<meta property="og:title" content="Pozvánka do skupiny Florbal &lt;Praha 9&gt;" />',
    );
    expect(html).toContain(
      'Florbal · Praha 9 · 5 členů. Přes odkaz se přidáš bez schvalování.',
    );
    expect(html).toContain(
      `<meta property="og:url" content="${frontendUrl}/pozvanka-do-skupiny/${CODE}" />`,
    );
    // a person goes on with z=nahled, which nginx never sends back here
    expect(html).toContain(
      `url=${frontendUrl}/pozvanka-do-skupiny/${CODE}?z=nahled`,
    );
    expect(html).not.toContain('<script');
  });

  it('counts the members in Czech', () => {
    expect(
      groupInvitePreviewDescription({ ...group, memberCount: 1 }),
    ).toContain('1 člen.');
    expect(
      groupInvitePreviewDescription({ ...group, memberCount: 3 }),
    ).toContain('3 členové.');
  });

  it('uses the group’s own photo when it has one', () => {
    const html = groupInvitePreviewHtml({
      code: CODE,
      group: { ...group, imageKey: 'k1' },
      frontendUrl,
    });
    expect(html).toContain(`content="${frontendUrl}/api/images/k1"`);
  });

  it('a code that leads nowhere gets the generic page', () => {
    const html = groupInvitePreviewHtml({
      code: CODE,
      group: null,
      frontendUrl,
    });
    expect(html).toContain(
      `<title>${GROUP_INVITE_PREVIEW_GENERIC_TITLE}</title>`,
    );
    expect(html).not.toContain('Florbal');
  });

  it('a malformed code never goes back into the page', () => {
    const html = groupInvitePreviewHtml({
      code: '"><script>',
      group,
      frontendUrl,
    });
    expect(html).not.toContain('<script');
    expect(html).not.toContain('&quot;&gt;');
    expect(html).toContain(`content="${frontendUrl}/skupiny"`);
    expect(html).not.toContain('Florbal');
  });
});

describe('group page preview (QA-A018)', () => {
  const id = 'cmx0wgljn00263jogqkt2ro0x';

  it('names the group, its activity, locality and members, and leads to its page', () => {
    const html = groupPagePreviewHtml({ id, group, frontendUrl });

    expect(html).toContain(
      '<meta property="og:title" content="Florbal &lt;Praha 9&gt;" />',
    );
    expect(html).toContain(groupPagePreviewDescription(group));
    expect(html).not.toContain('bez schvalování');
    expect(html).toContain(
      `<meta property="og:url" content="https://hobbyhub.test/skupiny/${id}" />`,
    );
    expect(html).toContain(`url=https://hobbyhub.test/skupiny/${id}?z=nahled`);
  });

  it('an unknown or deactivated group, or a malformed id: the generic page to the groups', () => {
    for (const html of [
      groupPagePreviewHtml({ id, group: null, frontendUrl }),
      groupPagePreviewHtml({ id: '"><script>', group, frontendUrl }),
    ]) {
      expect(html).toContain('<title>Skupiny na HobbyHubu</title>');
      expect(html).toContain('url=https://hobbyhub.test/skupiny"');
      expect(html).not.toContain('<script>');
    }
  });
});
