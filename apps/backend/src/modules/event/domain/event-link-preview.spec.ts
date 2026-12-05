import {
  eventPreviewDescription,
  eventPreviewHtml,
  eventPreviewImage,
  isPreviewable,
  previewOccupancy,
  type EventPreviewFacts,
} from './event-link-preview';

const ID = 'cmi4q2x7k0001s60h8d2b3f9z';
const UUID = '3f2b8c1e-9a4d-4e6b-8f7a-2c1d0e9b8a76';
const now = new Date('2026-12-01T10:00:00.000Z');
const urls = { frontendUrl: 'https://hobbyhub.test', now };

const event = (
  overrides: Partial<EventPreviewFacts> = {},
): EventPreviewFacts => ({
  title: 'Volejbal na Mírovém',
  activity: {
    id: 'a1',
    slug: 'volejbal',
    name: 'Volejbal',
    keywords: [],
    category: { id: 'c1', slug: 'sport', name: 'Sport', icon: 'ball' },
  },
  // Saturday 5 December, 17:00 in Prague
  startsAt: new Date('2026-12-05T16:00:00.000Z'),
  endsAt: null,
  address: 'Mírové náměstí 12, Ústí nad Orlicí',
  locality: { id: 'l1', slug: 'usti-nad-orlici', name: 'Ústí nad Orlicí' },
  capacity: {
    approvedCount: 4,
    offAppCount: 0,
    missingToMin: 2,
    freeSpots: 8,
    isFull: false,
  },
  maxParticipants: 12,
  imageKey: null,
  visibility: 'public',
  status: 'published',
  ...overrides,
});

const metaOf = (html: string, property: string): string | undefined =>
  new RegExp(`<meta (?:property|name)="${property}" content="([^"]*)" />`).exec(
    html,
  )?.[1];

describe('event link preview (#511)', () => {
  it('a public event: its title, start, place and occupancy', () => {
    const html = eventPreviewHtml({ ...urls, id: ID, event: event() });

    expect(metaOf(html, 'og:title')).toBe('Volejbal na Mírovém');
    expect(metaOf(html, 'twitter:title')).toBe('Volejbal na Mírovém');
    expect(metaOf(html, 'og:description')).toBe(
      'So 5. 12. · 17:00 · Mírové náměstí 12 · Ústí nad Orlicí · 4 z 12 · chybí 2',
    );
    expect(metaOf(html, 'twitter:description')).toBe(
      metaOf(html, 'og:description'),
    );
    expect(metaOf(html, 'og:type')).toBe('website');
    expect(metaOf(html, 'twitter:card')).toBe('summary_large_image');
  });

  it('its own photo, as an absolute URL on the same origin', () => {
    const html = eventPreviewHtml({
      ...urls,
      id: ID,
      event: event({ imageKey: 'b1c2d3e4-0000-4000-8000-000000000001' }),
    });

    expect(metaOf(html, 'og:image')).toBe(
      'https://hobbyhub.test/api/images/b1c2d3e4-0000-4000-8000-000000000001',
    );
    expect(metaOf(html, 'twitter:image')).toBe(metaOf(html, 'og:image'));
    expect(metaOf(html, 'og:image:alt')).toBe('Volejbal na Mírovém');
    // an uploaded photo keeps its own shape: no made-up size
    expect(metaOf(html, 'og:image:width')).toBeUndefined();
  });

  it('no upload: its activity’s photo, as the event card has it, 960 × 640', () => {
    const html = eventPreviewHtml({ ...urls, id: ID, event: event() });

    expect(metaOf(html, 'og:image')).toBe(
      'https://hobbyhub.test/og/aktivity/volejbal.webp',
    );
    expect(metaOf(html, 'twitter:image')).toBe(metaOf(html, 'og:image'));
    expect(metaOf(html, 'og:image:type')).toBe('image/webp');
    expect(metaOf(html, 'og:image:width')).toBe('960');
    expect(metaOf(html, 'og:image:height')).toBe('640');
    expect(metaOf(html, 'og:image:alt')).toBe('Volejbal');
  });

  it('no upload and an activity without a photo yet: the site’s picture, 1200 × 630', () => {
    const html = eventPreviewHtml({
      ...urls,
      id: ID,
      event: event({
        activity: { ...event().activity, slug: 'nova-aktivita' },
      }),
    });

    expect(metaOf(html, 'og:image')).toBe(
      'https://hobbyhub.test/og-hobbyhub.png',
    );
    expect(metaOf(html, 'og:image:type')).toBe('image/png');
    expect(metaOf(html, 'og:image:width')).toBe('1200');
    expect(metaOf(html, 'og:image:height')).toBe('630');
    expect(metaOf(html, 'og:image:alt')).toBe(
      'Logo HobbyHub na zeleném pozadí',
    );
  });

  it.each([
    ['link-only (private)', { visibility: 'private' as const }],
    ['members-only', { visibility: 'members' as const }],
    ['hidden', { status: 'hidden' as const }],
    ['deleted', { status: 'deleted' as const }],
  ])(
    'a %s event: the generic preview, no title, place or photo',
    (_, overrides) => {
      const html = eventPreviewHtml({
        ...urls,
        id: ID,
        event: event({ ...overrides, imageKey: 'secret-key' }),
      });

      expect(metaOf(html, 'og:title')).toBe(
        'HobbyHub – akce a parťáci na koníčky',
      );
      expect(metaOf(html, 'og:description')).toBe(
        'HobbyHub – najdi partu na sport, hry a další koníčky ve svém okolí.',
      );
      expect(metaOf(html, 'og:image')).toBe(
        'https://hobbyhub.test/og-hobbyhub.png',
      );
      expect(html).not.toContain('/og/aktivity/');
      expect(html).not.toContain('Volejbal');
      expect(html).not.toContain('Mírové');
      expect(html).not.toContain('secret-key');
    },
  );

  it('no such event: the generic preview', () => {
    const html = eventPreviewHtml({ ...urls, id: UUID, event: null });

    expect(metaOf(html, 'og:title')).toBe(
      'HobbyHub – akce a parťáci na koníčky',
    );
    expect(metaOf(html, 'og:url')).toBe(`https://hobbyhub.test/akce/${UUID}`);
  });

  it('a cancelled event says „Zrušeno“, without the occupancy', () => {
    const html = eventPreviewHtml({
      ...urls,
      id: ID,
      event: event({ status: 'cancelled' }),
    });

    expect(metaOf(html, 'og:title')).toBe('Volejbal na Mírovém');
    expect(metaOf(html, 'og:description')).toBe(
      'Zrušeno · So 5. 12. · 17:00 · Mírové náměstí 12 · Ústí nad Orlicí',
    );
  });

  it('an event that is over says „Proběhlo“', () => {
    expect(
      eventPreviewDescription(event(), new Date('2026-12-06T00:00:00.000Z')),
    ).toBe(
      'Proběhlo · So 5. 12. · 17:00 · Mírové náměstí 12 · Ústí nad Orlicí',
    );
  });

  it('escapes the title, and the page has no script', () => {
    const html = eventPreviewHtml({
      ...urls,
      id: ID,
      event: event({ title: '<script>alert("x")</script> & „Kuba’s“' }),
    });

    expect(html).not.toMatch(/<script/i);
    expect(metaOf(html, 'og:title')).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; „Kuba’s“',
    );
    expect(html).toContain(
      '<title>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; „Kuba’s“</title>',
    );
  });

  it('a title that breaks out of the attribute stays inside it', () => {
    const html = eventPreviewHtml({
      ...urls,
      id: ID,
      event: event({
        title: `"/><img src=x onerror=alert(1)>`,
        address: `'><img src=y>, Praha`,
      }),
    });

    expect(html).not.toContain('<img');
    expect(html).not.toMatch(/content=""\//);
  });

  it('og:url is the event link itself, not the API preview', () => {
    const html = eventPreviewHtml({ ...urls, id: ID, event: event() });

    // a crawler that follows it gets this page again, with the same og:url: the chain ends
    expect(metaOf(html, 'og:url')).toBe(`https://hobbyhub.test/akce/${ID}`);
    expect(html).not.toContain('/api/events');
  });

  it('a person goes on to the event with z=nahled, which nginx never sends back here', () => {
    const html = eventPreviewHtml({ ...urls, id: UUID, event: event() });

    expect(html).toContain(
      `<meta http-equiv="refresh" content="0;url=https://hobbyhub.test/akce/${UUID}?z=nahled" />`,
    );
    expect(html).toContain(
      `<a href="https://hobbyhub.test/akce/${UUID}?z=nahled">Pokračovat na HobbyHub</a>`,
    );
  });

  it('a malformed id never goes back into the page', () => {
    const html = eventPreviewHtml({
      ...urls,
      id: '"><script>x</script>',
      event: event(),
    });

    expect(html).not.toMatch(/<script/i);
    expect(metaOf(html, 'og:title')).toBe(
      'HobbyHub – akce a parťáci na koníčky',
    );
    expect(html).toContain('content="0;url=https://hobbyhub.test/"');
  });
});

describe('previewOccupancy (#511)', () => {
  it('counts the people outside the app (#556) as the detail does', () => {
    expect(
      previewOccupancy(
        event({
          capacity: {
            approvedCount: 3,
            offAppCount: 2,
            missingToMin: 0,
            freeSpots: 7,
            isFull: false,
          },
        }),
      ),
    ).toBe('5 z 12 · koná se');
  });

  it('as the share images write it', () => {
    expect(previewOccupancy(event())).toBe('4 z 12 · chybí 2');
    expect(
      previewOccupancy(
        event({
          capacity: {
            approvedCount: 8,
            offAppCount: 0,
            missingToMin: 0,
            freeSpots: 4,
            isFull: false,
          },
        }),
      ),
    ).toBe('8 z 12 · koná se');
    expect(
      previewOccupancy(
        event({
          maxParticipants: 8,
          capacity: {
            approvedCount: 8,
            offAppCount: 0,
            missingToMin: 0,
            freeSpots: 0,
            isFull: true,
          },
        }),
      ),
    ).toBe('8 z 8 · plno');
  });

  it('without a maximum, the count of people', () => {
    expect(
      previewOccupancy(
        event({
          maxParticipants: null,
          capacity: {
            approvedCount: 3,
            offAppCount: 0,
            missingToMin: 0,
            freeSpots: null,
            isFull: false,
          },
        }),
      ),
    ).toBe('3 lidi · koná se');
  });
});

describe('isPreviewable (#511)', () => {
  it('only a public event, published or cancelled', () => {
    expect(isPreviewable({ visibility: 'public', status: 'published' })).toBe(
      true,
    );
    expect(isPreviewable({ visibility: 'public', status: 'cancelled' })).toBe(
      true,
    );
    expect(isPreviewable({ visibility: 'private', status: 'published' })).toBe(
      false,
    );
    expect(isPreviewable({ visibility: 'members', status: 'published' })).toBe(
      false,
    );
    expect(isPreviewable({ visibility: 'public', status: 'hidden' })).toBe(
      false,
    );
  });

  describe('eventPreviewImage', () => {
    const at = 'https://hobbyhub.test';

    it('an upload wins over the activity’s photo', () => {
      expect(eventPreviewImage(event({ imageKey: 'k1' }), at)).toEqual({
        url: 'https://hobbyhub.test/api/images/k1',
        alt: 'Volejbal na Mírovém',
        size: null,
        type: 'image/webp',
      });
    });

    it('no upload: the activity’s photo under its slug', () => {
      expect(
        eventPreviewImage(
          event({
            activity: { ...event().activity, slug: 'beh', name: 'Běh' },
          }),
          at,
        ),
      ).toEqual({
        url: 'https://hobbyhub.test/og/aktivity/beh.webp',
        alt: 'Běh',
        size: { width: 960, height: 640 },
        type: 'image/webp',
      });
    });

    it('the generic preview: the site’s picture', () => {
      expect(eventPreviewImage(null, at).url).toBe(
        'https://hobbyhub.test/og-hobbyhub.png',
      );
    });
  });
});
