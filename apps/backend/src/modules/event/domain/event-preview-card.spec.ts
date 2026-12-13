import { join } from 'node:path';
import { loadFace } from '@/shared/text/text-path';
import type { EventPreviewFacts } from './event-link-preview';
import {
  previewCardFacts,
  previewCardOverlay,
  type PreviewCardFaces,
} from './event-preview-card';

const now = new Date('2026-12-01T10:00:00.000Z');

const event = (
  overrides: Partial<EventPreviewFacts> = {},
): EventPreviewFacts => ({
  title: 'Florbal Podvinný mlýn – volná hra',
  activity: {
    id: 'a1',
    slug: 'florbal',
    name: 'Florbal',
    keywords: [],
    category: { id: 'c1', slug: 'sport', name: 'Sport', icon: 'ball' },
  },
  // Saturday 5 December, 17:00 in Prague
  startsAt: new Date('2026-12-05T16:00:00.000Z'),
  endsAt: null,
  address: 'Sportovní hala Podvinný mlýn, Praha 9',
  locality: { id: 'l1', slug: 'praha-9', name: 'Praha 9' },
  capacity: {
    approvedCount: 3,
    offAppCount: 0,
    missingToMin: 1,
    freeSpots: 5,
    isFull: false,
  },
  maxParticipants: 8,
  imageKey: null,
  visibility: 'public',
  status: 'published',
  ...overrides,
});

describe('the link preview card (N44, Figma „N44 B“)', () => {
  it('says when, where and how full, and „Chybí 1“ while people are missing', () => {
    expect(previewCardFacts(event(), now)).toEqual({
      title: 'Florbal Podvinný mlýn – volná hra',
      line: 'So 5. 12. · 17:00 · Praha 9 · 3 z 8',
      chip: 'Chybí 1',
    });
  });

  it('no chip once the minimum is there; without a maximum the count of people', () => {
    expect(
      previewCardFacts(
        event({
          capacity: {
            approvedCount: 5,
            offAppCount: 0,
            missingToMin: 0,
            freeSpots: null,
            isFull: false,
          },
          maxParticipants: null,
        }),
        now,
      ),
    ).toEqual({
      title: 'Florbal Podvinný mlýn – volná hra',
      line: 'So 5. 12. · 17:00 · Praha 9 · 5 lidí',
      chip: null,
    });
  });

  it('cancelled or over: says so, no count and no chip', () => {
    expect(previewCardFacts(event({ status: 'cancelled' }), now)).toMatchObject(
      {
        line: 'Zrušeno · So 5. 12. · 17:00 · Praha 9',
        chip: null,
      },
    );
    expect(
      previewCardFacts(event(), new Date('2026-12-07T10:00:00.000Z')),
    ).toMatchObject({
      line: 'Proběhlo · So 5. 12. · 17:00 · Praha 9',
      chip: null,
    });
  });

  describe('the drawing', () => {
    const files = (pkg: string, name: string, weight: number) =>
      ['latin', 'latin-ext'].map((subset) =>
        require.resolve(
          join(pkg, 'files', `${name}-${subset}-${weight}-normal.woff`),
        ),
      );
    const faces: PreviewCardFaces = {
      title: loadFace(files('@fontsource/geist', 'geist', 600)),
      body: loadFace(files('@fontsource/geist', 'geist', 400)),
      logo: loadFace(
        files('@fontsource/bricolage-grotesque', 'bricolage-grotesque', 700),
      ),
    };

    it('text as outlines only: no <text>, so it needs no font on the server', () => {
      const svg = previewCardOverlay(previewCardFacts(event(), now), faces);

      expect(svg).toMatch(/^<svg [^>]*width="1200" height="630"/);
      expect(svg).not.toContain('<text');
      // the title, the line, the chip and the logo's word, each an outline
      expect(svg.match(/<path /g)).toHaveLength(4);
      // the chip's lime box
      expect(svg).toContain('fill="#B9F53C"');
    });

    it('without people missing no lime box', () => {
      const svg = previewCardOverlay(
        previewCardFacts(
          event({ capacity: { ...event().capacity, missingToMin: 0 } }),
          now,
        ),
        faces,
      );

      expect(svg).not.toContain('fill="#B9F53C"');
      expect(svg.match(/<path /g)).toHaveLength(3);
    });
  });
});
