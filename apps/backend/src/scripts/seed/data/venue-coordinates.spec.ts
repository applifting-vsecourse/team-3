import { communityEvents } from './community-data';
import { czechTowns } from './czech-towns';
import { demoEvents, demoLocalities } from './demo-data';
import { groupEvents } from './group-events-data';
import { generatedPastEvents } from './past-data';
import {
  presentationEvents,
  presentationPastEvents,
} from './presentation-data';
import { pastEvents } from './rating-data';
import { showcaseEvents, showcasePastEvents } from './showcase-data';
import { VENUE_COORDINATES } from './venue-coordinates';

// Špendlík akce má stát na místě z adresy, ne „někde u náměstí“: na stagingu
// ležela Atletika v Ústí v lese na Andrlově chlumu místo na stadionu.

const localities = new Map(
  [...demoLocalities, ...czechTowns].map((l) => [l.slug, l]),
);

const allEvents: {
  address: string;
  localitySlug: string;
  lat: number;
  lng: number;
}[] = [
  ...communityEvents,
  ...groupEvents,
  ...generatedPastEvents,
  ...showcaseEvents,
  ...showcasePastEvents,
  ...presentationEvents,
  ...presentationPastEvents,
  ...demoEvents,
  ...pastEvents,
];

/** Vzdálenost dvou bodů v km (stačí rovinná aproximace, jde o jednotky km). */
const distanceKm = (
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number => {
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng) * Math.cos(toRad((a.lat + b.lat) / 2));
  return 6371 * Math.hypot(dLat, dLng);
};

describe('venue coordinates', () => {
  it('puts every event with a known venue exactly on that venue', () => {
    for (const event of allEvents) {
      const venue = VENUE_COORDINATES[event.address];
      if (!venue) continue;
      expect([event.address, event.lat, event.lng]).toEqual([
        event.address,
        venue.lat,
        venue.lng,
      ]);
    }
  });

  it('keeps every venue within 8 km of the centre of its events’ locality', () => {
    for (const event of allEvents) {
      const venue = VENUE_COORDINATES[event.address];
      if (!venue) continue;
      const locality = localities.get(event.localitySlug);
      expect(`${event.localitySlug} ${Boolean(locality)}`).toBe(
        `${event.localitySlug} true`,
      );
      expect([event.address, distanceKm(venue, locality!) < 8]).toEqual([
        event.address,
        true,
      ]);
    }
  });

  it('lists only venues some event uses', () => {
    const used = new Set(allEvents.map((e) => e.address));
    expect(Object.keys(VENUE_COORDINATES).filter((a) => !used.has(a))).toEqual(
      [],
    );
  });

  it('puts the athletics in Ústí nad Orlicí on the stadium, not on Andrlův chlum', () => {
    const andrluvChlum = { lat: 49.96, lng: 16.3738 };
    const athletics = allEvents.filter(
      (e) =>
        e.localitySlug === 'usti-nad-orlici' &&
        e.address.startsWith('Atletický stadion'),
    );
    expect(athletics.length).toBeGreaterThan(1);
    for (const event of athletics) {
      expect(distanceKm(event, andrluvChlum)).toBeGreaterThan(1.5);
      expect(VENUE_COORDINATES[event.address]).toBeDefined();
    }
  });
});
