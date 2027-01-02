import {
  composeAnnouncement,
  composeEventMessage,
  composeFriendMessage,
  composeGroupDeactivatedMessage,
  composeGroupMemberRemovedMessage,
  composeGroupRequestMessage,
  composeMessage,
  composePromotionMessage,
  MessageContext,
} from './messages';
import { NotifiedEvent } from './notification';

const event: NotifiedEvent = {
  id: 'e1',
  title: 'Deskovky ve středu',
  startsAt: new Date('2026-11-11T17:00:00.000Z'),
  endsAt: null,
  address: 'Herna Karlín, Křižíkova 52, Praha 8',
  cancelReason: null,
  approvedCount: 3,
  offAppCount: 0,
  maxParticipants: 6,
  organizerId: 'u1',
  emailOnJoin: false,
};

const context = (overrides: Partial<MessageContext> = {}): MessageContext => ({
  event,
  person: { name: 'Jana Nováková' },
  frontendUrl: 'https://hobbyhub.example/',
  ...overrides,
});

const textOf = (message: ReturnType<typeof composeMessage>): string =>
  [
    message.subject,
    message.email.preview,
    message.email.heading,
    ...message.email.paragraphs,
    ...message.email.details.map(({ label, value }) => `${label}: ${value}`),
    message.email.quote?.text ?? '',
  ].join('\n');

describe('the next event to who went last time (QA-A062)', () => {
  it('says who organizes it, when and where, and why the e-mail came', () => {
    const message = composeMessage(
      { type: 'event-repeated', eventId: 'e1', fromEventId: 'e0' },
      context(),
    );

    expect(message.subject).toBe('Další termín: Deskovky ve středu');
    expect(message.email.paragraphs[0]).toBe(
      'Jana Nováková pořádá další termín akce „Deskovky ve středu“. Dáváme ti vědět, protože minule to bylo i s tebou.',
    );
    expect(message.email.details.map(({ label }) => label)).toEqual([
      'Termín',
      'Místo',
    ]);
    expect(message.email.action).toEqual({
      label: 'Zobrazit akci',
      url: 'https://hobbyhub.example/akce/e1',
    });
  });
});

describe('composeMessage', () => {
  it('an approved request says the user has a place, with the time and the place', () => {
    const message = composeMessage(
      {
        type: 'request-decided',
        eventId: 'e1',
        userIds: ['u2'],
        outcome: 'approved',
      },
      context({ person: null }),
    );

    expect(message.subject).toBe('Máš místo na akci: Deskovky ve středu');
    expect(message.email.heading).toBe('Máš místo');
    expect(message.email.paragraphs[0]).toBe(
      'Tvoje žádost o účast na akci „Deskovky ve středu“ byla schválena.',
    );
    expect(message.email.details).toEqual([
      { label: 'Termín', value: 'st 11. 11. 2026 v 18:00' },
      { label: 'Místo', value: 'Herna Karlín, Křižíkova 52, Praha 8' },
    ]);
    expect(message.email.action).toEqual({
      label: 'Zobrazit akci',
      url: 'https://hobbyhub.example/akce/e1',
    });
  });

  // #465: the event started before the organizer decided; nobody to blame, a way on
  it('a request left undecided at the start says it can no longer be decided and leads to other events', () => {
    const message = composeMessage(
      {
        type: 'request-decided',
        eventId: 'e1',
        userIds: ['u2'],
        outcome: 'expired',
      },
      context({ person: null }),
    );

    expect(message.subject).toBe(
      'Žádost o účast už vyřídit nejde: Deskovky ve středu',
    );
    expect(message.email.paragraphs[0]).toBe(
      'Akce „Deskovky ve středu“ začala dřív, než byla tvoje žádost vyřízená. Schválit ani zamítnout ji už nejde.',
    );
    expect(message.email.action).toEqual({
      label: 'Najít jinou akci',
      url: 'https://hobbyhub.example/akce',
    });
  });

  // #464: the organizer's e-mail carries the reason and leads to their events (the detail is 404 now)
  it('a hidden event tells its organizer why, without a link to the event it can no longer open', () => {
    const message = composeMessage(
      { type: 'event-hidden', eventId: 'e1', reason: 'Podvodná akce' },
      context({ person: null }),
    );

    expect(message.subject).toBe(
      'Akce skrytá správou HobbyHubu: Deskovky ve středu',
    );
    expect(message.email.quote).toEqual({
      label: 'Důvod',
      text: 'Podvodná akce',
    });
    // a reply goes to EMAIL_FROM, nobody's inbox (review #507)
    expect(message.email.paragraphs.join(' ')).not.toContain('odpověz');
    expect(message.email.action).toEqual({
      label: 'Otevřít HobbyHub',
      url: 'https://hobbyhub.example/',
    });
  });

  it('a rejected request says so without blaming anyone and points to the event', () => {
    const message = composeMessage(
      {
        type: 'request-decided',
        eventId: 'e1',
        userIds: ['u2'],
        outcome: 'rejected',
      },
      context({ person: null }),
    );

    expect(message.subject).toBe(
      'Žádost o účast nebyla přijata: Deskovky ve středu',
    );
    expect(message.email.paragraphs[0]).toBe(
      'Tvoje žádost o účast na akci „Deskovky ve středu“ nebyla přijata.',
    );
    expect(message.email.action.url).toBe('https://hobbyhub.example/akce/e1');
  });

  it('a new time tells the new and the old one, and what to do if it does not suit', () => {
    const message = composeMessage(
      {
        type: 'event-changed',
        eventId: 'e1',
        change: {
          when: {
            from: { startsAt: event.startsAt, endsAt: null },
            to: {
              startsAt: new Date('2026-11-12T17:00:00.000Z'),
              endsAt: null,
            },
          },
          place: null,
          price: null,
        },
      },
      context({ person: null }),
    );

    expect(message.subject).toBe('Změna u akce: Deskovky ve středu');
    expect(message.email.paragraphs[0]).toBe(
      'U akce „Deskovky ve středu“ se změnil termín.',
    );
    expect(message.email.paragraphs[1]).toContain('odhlas se z akce');
    expect(message.email.details).toEqual([
      {
        label: 'Nový termín',
        value: 'čt 12. 11. 2026 v 18:00 (dříve st 11. 11. 2026 v 18:00)',
      },
    ]);
  });

  it('a new place tells the new and the old one; time and place together say both', () => {
    const place = {
      from: 'Herna Karlín, Křižíkova 52, Praha 8',
      to: 'Kavárna Louvre, Praha 1',
    };
    const placeOnly = composeMessage(
      {
        type: 'event-changed',
        eventId: 'e1',
        change: { when: null, place, price: null },
      },
      context({ person: null }),
    );
    const both = composeMessage(
      {
        type: 'event-changed',
        eventId: 'e1',
        change: {
          when: {
            from: { startsAt: event.startsAt, endsAt: null },
            to: {
              startsAt: event.startsAt,
              endsAt: new Date('2026-11-11T19:00:00.000Z'),
            },
          },
          place,
          price: null,
        },
      },
      context({ person: null }),
    );

    expect(placeOnly.email.paragraphs[0]).toBe(
      'U akce „Deskovky ve středu“ se změnilo místo.',
    );
    expect(placeOnly.email.details).toEqual([
      {
        label: 'Nové místo',
        value:
          'Kavárna Louvre, Praha 1 (dříve Herna Karlín, Křižíkova 52, Praha 8)',
      },
    ]);
    expect(both.email.paragraphs[0]).toBe(
      'U akce „Deskovky ve středu“ se změnil termín i místo.',
    );
    expect(both.email.details.map(({ label }) => label)).toEqual([
      'Nový termín',
      'Nové místo',
    ]);
  });

  // #543: those signed up pay it, so a new price is their news
  it('a new price tells the new and the old one; free and not given say so', () => {
    const priced = (
      from: number | null,
      to: number | null,
    ): ReturnType<typeof composeMessage> =>
      composeMessage(
        {
          type: 'event-changed',
          eventId: 'e1',
          change: { when: null, place: null, price: { from, to } },
        },
        context({ person: null }),
      );

    expect(priced(0, 150).email.paragraphs[0]).toBe(
      'U akce „Deskovky ve středu“ se změnila cena.',
    );
    expect(priced(0, 150).email.details).toEqual([
      { label: 'Cena', value: '150 Kč na osobu (dříve zdarma)' },
    ]);
    expect(priced(null, 1200).email.details).toEqual([
      { label: 'Cena', value: '1\u00a0200 Kč na osobu (dříve neuvedena)' },
    ]);
    expect(priced(80, 0).email.details).toEqual([
      { label: 'Cena', value: 'Zdarma (dříve 80 Kč na osobu)' },
    ]);
  });

  it('time, place and price together: one verb by the first noun, all three listed', () => {
    const message = composeMessage(
      {
        type: 'event-changed',
        eventId: 'e1',
        change: {
          when: {
            from: { startsAt: event.startsAt, endsAt: null },
            to: {
              startsAt: new Date('2026-11-12T17:00:00.000Z'),
              endsAt: null,
            },
          },
          place: { from: 'A', to: 'B' },
          price: { from: 100, to: 120 },
        },
      },
      context({ person: null }),
    );

    expect(message.email.paragraphs[0]).toBe(
      'U akce „Deskovky ve středu“ se změnil termín, místo i cena.',
    );
    expect(message.email.details.map(({ label }) => label)).toEqual([
      'Nový termín',
      'Nové místo',
      'Cena',
    ]);
  });

  it('a moved pin with the same address says the position changed', () => {
    const message = composeMessage(
      {
        type: 'event-changed',
        eventId: 'e1',
        change: {
          when: null,
          place: { from: event.address, to: event.address },
          price: null,
        },
      },
      context({ person: null }),
    );

    expect(message.email.details).toEqual([
      {
        label: 'Místo',
        value: `${event.address} (poloha na mapě se změnila)`,
      },
    ]);
  });

  it('a cancellation says what was cancelled and quotes the reason', () => {
    const message = composeMessage(
      { type: 'event-cancelled', eventId: 'e1' },
      context({
        person: null,
        event: { ...event, cancelReason: 'Herna má zavřeno.' },
      }),
    );

    expect(message.subject).toBe('Akce zrušena: Deskovky ve středu');
    expect(message.email.paragraphs[0]).toBe(
      'Akce „Deskovky ve středu“, která měla být st 11. 11. 2026 v 18:00, byla zrušena.',
    );
    expect(message.email.quote).toEqual({
      label: 'Důvod zrušení',
      text: 'Herna má zavřeno.',
    });
    expect(message.email.action.url).toBe('https://hobbyhub.example/akce/e1');
  });

  // PO-08 (#547): first come, first served – the e-mail promises no reserved place
  it('a freed place tells whoever waits, says nothing is held and leads to the event', () => {
    const message = composeMessage(
      { type: 'place-freed', eventId: 'e1' },
      context({ person: null }),
    );

    expect(message.subject).toBe('Uvolnilo se místo: Deskovky ve středu');
    expect(message.email.preview).toBe(
      'Na akci „Deskovky ve středu“ se uvolnilo místo.',
    );
    expect(message.email.paragraphs).toEqual([
      'Na akci „Deskovky ve středu“, která bude st 11. 11. 2026 v 18:00, se uvolnilo místo. Čekáš na něj, tak ti dáváme vědět.',
      'Do začátku zbývá méně než 24 hodin, takže místo nikomu nepřidělujeme. Dostane ho, kdo se přihlásí první.',
    ]);
    expect(message.email.action).toEqual({
      label: 'Přihlásit se na akci',
      url: 'https://hobbyhub.example/akce/e1',
    });
  });

  it('who got the place from the waitlist hears it is theirs and how to give it up (#79)', () => {
    const message = composeMessage(
      { type: 'place-assigned', eventId: 'e1', participantId: 'u2' },
      context({ person: null }),
    );

    expect(message.subject).toBe('Máš místo na akci: Deskovky ve středu');
    expect(message.email.paragraphs).toEqual([
      'Na akci „Deskovky ve středu“ se uvolnilo místo. Z lidí, kteří na něj čekají, jsi na řadě ty, takže je tvoje.',
      'Když nemůžeš přijít, odhlas se, ať místo dostane další v pořadí.',
    ]);
    expect(message.email.action.url).toBe('https://hobbyhub.example/akce/e1');
  });

  it('a freed place on an event with approval asks for a request, the organizer decides (#455)', () => {
    const message = composeMessage(
      { type: 'place-freed', eventId: 'e1' },
      context({ event: { ...event, approvalMode: 'approval' }, person: null }),
    );

    expect(message.email.paragraphs[1]).toBe(
      'Pošli žádost o účast, rozhodne organizátor.',
    );
    expect(textOf(message)).not.toContain('první');
    expect(message.email.action).toEqual({
      label: 'Poslat žádost',
      url: 'https://hobbyhub.example/akce/e1',
    });
  });

  it('a cancellation without a stored reason has no quote', () => {
    const message = composeMessage(
      { type: 'event-cancelled', eventId: 'e1' },
      context({ person: null }),
    );

    expect(message.email.quote).toBeNull();
  });

  it('a new request names the applicant, quotes their message and links to the management', () => {
    const message = composeMessage(
      {
        type: 'request-received',
        eventId: 'e1',
        applicantId: 'u2',
        message: 'Hraju rád a pozvu kamaráda.',
      },
      context(),
    );

    expect(message.subject).toBe('Nová žádost o účast: Deskovky ve středu');
    expect(message.email.paragraphs[0]).toBe(
      'Jana Nováková se chce zúčastnit akce „Deskovky ve středu“. Žádost čeká na tvoje rozhodnutí.',
    );
    expect(message.email.quote).toEqual({
      label: 'Zpráva k žádosti',
      text: 'Hraju rád a pozvu kamaráda.',
    });
    expect(message.email.action).toEqual({
      label: 'Vyřídit žádost',
      url: 'https://hobbyhub.example/akce/e1#zadosti',
    });
  });

  it('a request without a message has no quote; an unknown applicant is „Někdo“', () => {
    const message = composeMessage(
      {
        type: 'request-received',
        eventId: 'e1',
        applicantId: 'u2',
        message: null,
      },
      context({ person: null }),
    );

    expect(message.email.quote).toBeNull();
    expect(message.email.paragraphs[0]).toContain('Někdo se chce zúčastnit');
  });

  it('somebody leaving names them and says how many are still in', () => {
    const message = composeMessage(
      { type: 'participant-left', eventId: 'e1', participantId: 'u2' },
      context(),
    );

    expect(message.subject).toBe('Odhlášení z akce: Deskovky ve středu');
    expect(message.email.paragraphs[0]).toBe(
      'Jana Nováková už na akci „Deskovky ve středu“ nejde. Místo je zase volné.',
    );
    expect(message.email.details).toContainEqual({
      label: 'Přihlášených',
      value: '3 z 6',
    });
    expect(message.email.action).toEqual({
      label: 'Zobrazit účastníky',
      url: 'https://hobbyhub.example/akce/e1#ucastnici',
    });
  });

  it('the place that somebody from the waitlist has already is not free', () => {
    const message = composeMessage(
      { type: 'participant-left', eventId: 'e1', participantId: 'u2' },
      context({ event: { ...event, maxParticipants: 6, approvedCount: 6 } }),
    );
    expect(message.email.paragraphs[0]).toBe(
      'Jana Nováková už na akci „Deskovky ve středu“ nejde.',
    );
  });

  it('without a maximum there is no place to free, so it says nothing of one (QA-A160)', () => {
    const message = composeMessage(
      { type: 'participant-left', eventId: 'e1', participantId: 'u2' },
      context({ event: { ...event, maxParticipants: null } }),
    );
    expect(message.email.paragraphs[0]).toBe(
      'Jana Nováková už na akci „Deskovky ve středu“ nejde.',
    );
  });

  it('a place the group’s admins took says so, not „už nejde“ (QA-A077)', () => {
    const message = composeMessage(
      {
        type: 'participant-left',
        eventId: 'e1',
        participantId: 'u2',
        reason: 'removed',
      },
      context(),
    );

    expect(message.subject).toBe('Odebrání z akce: Deskovky ve středu');
    expect(message.email.heading).toBe('Odebrání z akce');
    expect(message.email.paragraphs[0]).toBe(
      'Jana Nováková: přihlášku na akci „Deskovky ve středu“ odebrala správa skupiny. Místo je zase volné.',
    );
  });

  it('the people off the app (#556) take places in the count, and the e-mail says how many', () => {
    const message = composeMessage(
      { type: 'participant-left', eventId: 'e1', participantId: 'u2' },
      context({ event: { ...event, offAppCount: 2 } }),
    );
    expect(message.email.details).toContainEqual({
      label: 'Přihlášených',
      value: '5 z 6, z toho 2 mimo aplikaci',
    });
    const noMax = composeMessage(
      { type: 'participant-left', eventId: 'e1', participantId: 'u2' },
      context({ event: { ...event, offAppCount: 2, maxParticipants: null } }),
    );
    expect(noMax.email.details).toContainEqual({
      label: 'Přihlášených',
      value: '5, z toho 2 mimo aplikaci',
    });
  });

  it('every message links to the event, is Czech and says „ty“, and names no gender of the organizer', () => {
    const messages = [
      composeMessage(
        {
          type: 'request-decided',
          eventId: 'e1',
          userIds: ['u2'],
          outcome: 'approved',
        },
        context(),
      ),
      composeMessage(
        {
          type: 'request-decided',
          eventId: 'e1',
          userIds: ['u2'],
          outcome: 'rejected',
        },
        context(),
      ),
      composeMessage(
        {
          type: 'event-changed',
          eventId: 'e1',
          change: {
            when: null,
            place: { from: 'A', to: 'B' },
            price: null,
          },
        },
        context(),
      ),
      composeMessage({ type: 'event-cancelled', eventId: 'e1' }, context()),
      composeMessage({ type: 'place-freed', eventId: 'e1' }, context()),
      composeMessage(
        { type: 'event-repeated', eventId: 'e1', fromEventId: 'e0' },
        context(),
      ),
      composeMessage(
        {
          type: 'request-received',
          eventId: 'e1',
          applicantId: 'u2',
          message: null,
        },
        context(),
      ),
      composeMessage(
        { type: 'participant-left', eventId: 'e1', participantId: 'u2' },
        context(),
      ),
    ];

    for (const message of messages) {
      expect(message.email.action.url).toContain('/akce/e1');
      // vykání and the gendered „organizátor schválil / nepřijal“
      expect(textOf(message)).not.toMatch(
        /\b(Vaše|Vás|Vám|váš|vaši)\b|organizátor (schválil|nepřijal|zrušil)/i,
      );
    }
  });

  describe('composeAnnouncement (#194, Figma E-01 type 8)', () => {
    const announcement = {
      id: 'an1',
      subject: 'Přes svátky se nehraje',
      body: 'Poslední hra v roce bude 16. 12.\nPak pauza do 6. 1.\n\nAkce na leden založím do konce prosince.',
      senderId: 'u1',
      group: { id: 'g1', name: 'Florbal Podvinný mlýn' },
    };

    it('the subject names the group, the heading and text are the admin’s words', () => {
      const message = composeAnnouncement(
        announcement,
        'https://hobbyhub.example/',
      );

      expect(message.subject).toBe(
        'Florbal Podvinný mlýn: Přes svátky se nehraje',
      );
      expect(message.email.heading).toBe('Přes svátky se nehraje');
      // blank lines split paragraphs; a single line break stays inside one
      expect(message.email.paragraphs).toEqual([
        'Poslední hra v roce bude 16. 12.\nPak pauza do 6. 1.',
        'Akce na leden založím do konce prosince.',
      ]);
      expect(message.email.action).toEqual({
        label: 'Stránka skupiny',
        url: 'https://hobbyhub.example/skupiny/g1',
      });
    });

    it('the preview is the start of the text on one line', () => {
      const { email } = composeAnnouncement(
        { ...announcement, body: `Ahoj\nvšem. ${'a'.repeat(200)}` },
        'https://hobbyhub.example/',
      );

      expect(email.preview.startsWith('Ahoj všem. aaa')).toBe(true);
      expect(email.preview).toHaveLength(140);
      expect(email.preview.endsWith('…')).toBe(true);
    });
  });

  describe('composeEventMessage (#176, Figma E-01 type 7)', () => {
    const message = {
      id: 'm1',
      subject: 'Hrajeme v malé tělocvičně',
      body: 'Sraz v 17:50 u vchodu.\nVezmi si sálovky.\n\nMíče mám.',
      senderId: 'u1',
      event: { id: 'e1', title: 'Volejbal na Pankráci' },
    };

    it('the subject names the event, the heading and text are the organizer’s words, the button opens the detail', () => {
      const composed = composeEventMessage(
        message,
        'https://hobbyhub.example/',
      );

      expect(composed.subject).toBe(
        'Volejbal na Pankráci: Hrajeme v malé tělocvičně',
      );
      expect(composed.email.heading).toBe('Hrajeme v malé tělocvičně');
      expect(composed.email.paragraphs).toEqual([
        'Sraz v 17:50 u vchodu.\nVezmi si sálovky.',
        'Míče mám.',
      ]);
      expect(composed.email.action).toEqual({
        label: 'Detail akce',
        url: 'https://hobbyhub.example/akce/e1',
      });
      expect(composed.email.preview).toBe(
        'Sraz v 17:50 u vchodu. Vezmi si sálovky. Míče mám.',
      );
    });
  });
});

describe('composeFriendMessage (#307, #86)', () => {
  const petr = { id: 'u7', name: 'Petr Malý' };

  it('a request leads to the requests waiting for the user', () => {
    const message = composeFriendMessage(
      { type: 'friend-request', fromId: 'u7', toId: 'u1' },
      petr,
      'https://hobbyhub.example/',
    );
    expect(message.subject).toBe('Žádost o přátelství: Petr Malý');
    expect(message.email.action).toEqual({
      label: 'Zobrazit žádost',
      url: 'https://hobbyhub.example/profil/pratele?tab=zadosti',
    });
  });

  it('an acceptance leads to the new friend’s profile', () => {
    const message = composeFriendMessage(
      { type: 'friend-accepted', fromId: 'u7', toId: 'u1' },
      petr,
      'https://hobbyhub.example/',
    );
    expect(message.subject).toBe('Jste přátelé: Petr Malý');
    expect(message.email.action).toEqual({
      label: 'Zobrazit profil',
      url: 'https://hobbyhub.example/uzivatele/u7',
    });
  });

  it('joining through the invite leads to the newcomer’s profile, no „add“ (#406)', () => {
    const message = composeFriendMessage(
      {
        type: 'friend-invite-joined',
        fromId: 'u7',
        toId: 'u1',
        friendship: null,
      },
      petr,
      'https://hobbyhub.example/',
    );
    expect(message.subject).toBe('Petr Malý je na HobbyHubu díky tvé pozvánce');
    expect(message.email.paragraphs[0]).toBe(
      'Petr Malý je nově na HobbyHubu díky tvé pozvánce.',
    );
    // „Teď ne“: no request waits, so the e-mail doesn't talk about one
    expect(message.email.paragraphs[2]).toBe(
      'Neznáš toho člověka? V Můj profil › Pozvi kamaráda si vytvoř nový odkaz, starý tím přestane platit.',
    );
    expect(message.email.action).toEqual({
      label: 'Zobrazit profil',
      url: 'https://hobbyhub.example/uzivatele/u7',
    });
  });

  it('joining with a request: one e-mail with the request, to the profile where it is decided (#554)', () => {
    const message = composeFriendMessage(
      {
        type: 'friend-invite-joined',
        fromId: 'u7',
        toId: 'u1',
        friendship: 'requested',
      },
      petr,
      'https://hobbyhub.example/',
    );
    expect(message.subject).toBe(
      'Petr Malý je na HobbyHubu díky tvé pozvánce a chce být v přátelích',
    );
    expect(message.email.paragraphs).toEqual([
      'Petr Malý je nově na HobbyHubu díky tvé pozvánce a posílá ti žádost o přátelství.',
      'Když žádost přijmeš, uvidíte navzájem, na které akce jdete.',
      'Neznáš toho člověka? Žádost nepřijímej a v Můj profil › Pozvi kamaráda si vytvoř nový odkaz, starý tím přestane platit.',
    ]);
    expect(message.email.action).toEqual({
      label: 'Zobrazit žádost',
      url: 'https://hobbyhub.example/uzivatele/u7',
    });
  });

  it('the newcomer accepted the inviter’s own request: friends, and how to undo it (#554)', () => {
    const message = composeFriendMessage(
      {
        type: 'friend-invite-joined',
        fromId: 'u7',
        toId: 'u1',
        friendship: 'friends',
      },
      petr,
      'https://hobbyhub.example/',
    );
    expect(message.email.paragraphs[0]).toBe(
      'Petr Malý je nově na HobbyHubu díky tvé pozvánce. Jste přátelé.',
    );
    expect(message.email.paragraphs[2]).toBe(
      'Neznáš toho člověka? Odeber tohoto člověka z přátel a v Můj profil › Pozvi kamaráda si vytvoř nový odkaz, starý tím přestane platit.',
    );
  });

  // DESIGN.md › Copy: the app doesn't know the newcomer's gender (review #564)
  it.each(['requested', 'friends', null] as const)(
    'the invite e-mail names no gender of the newcomer (%s)',
    (friendship) => {
      const message = composeFriendMessage(
        { type: 'friend-invite-joined', fromId: 'u7', toId: 'u1', friendship },
        petr,
        'https://hobbyhub.example/',
      );
      const text = [
        message.subject,
        message.email.preview,
        message.email.heading,
        ...message.email.paragraphs,
      ].join(' ');
      const words = text.split(/[^\p{L}]+/u);
      for (const pronoun of [
        'ho',
        'něj',
        'něho',
        'jemu',
        'mu',
        'jeho',
        'on',
        'ona',
        'jí',
        'její',
      ]) {
        expect(words).not.toContain(pronoun);
      }
      // nor a past tense about them („se zaregistroval/a“, „poslal/a“)
      expect(text).not.toMatch(
        /(registroval|poslal|přijal|přidal|připojil)a?\b/u,
      );
    },
  );
});

describe('composeGroupRequestMessage (#86)', () => {
  const group = { id: 'g1', name: 'Volejbal Pankrác' };

  it('the admins get the request with its message and a link to the management', () => {
    const message = composeGroupRequestMessage(
      {
        type: 'group-join-request',
        groupId: 'g1',
        applicantId: 'u2',
        message: 'Hraju dva roky.',
      },
      group,
      { name: 'Jana' },
      'https://hobbyhub.example/',
    );
    expect(message.subject).toBe('Nová žádost o vstup: Volejbal Pankrác');
    expect(message.email.quote).toEqual({
      label: 'Zpráva k žádosti',
      text: 'Hraju dva roky.',
    });
    expect(message.email.action).toEqual({
      label: 'Vyřídit žádost',
      url: 'https://hobbyhub.example/skupiny/g1/sprava',
    });
  });

  // review #509: no gender for the previous admin (DESIGN.md › Copy)
  it('the new admin hears the group is theirs, with no gender for the previous admin', () => {
    const message = composeGroupRequestMessage(
      {
        type: 'group-request-decided',
        groupId: 'g1',
        userId: 'u2',
        outcome: 'admin',
      },
      group,
      null,
      'https://hobbyhub.example/',
    );
    expect(message.subject).toBe('Jsi správce skupiny: Volejbal Pankrác');
    const text = message.email.paragraphs.join(' ');
    expect(text).toContain('Skupina „Volejbal Pankrác“ je teď tvoje.');
    expect(text).not.toMatch(/předal|pořádal/);
    expect(message.email.action.url).toBe(
      'https://hobbyhub.example/skupiny/g1/sprava',
    );
  });

  it('the applicant gets the decision with a link to the group', () => {
    const approved = composeGroupRequestMessage(
      {
        type: 'group-request-decided',
        groupId: 'g1',
        userId: 'u2',
        outcome: 'approved',
      },
      group,
      null,
      'https://hobbyhub.example/',
    );
    const rejected = composeGroupRequestMessage(
      {
        type: 'group-request-decided',
        groupId: 'g1',
        userId: 'u2',
        outcome: 'rejected',
      },
      group,
      null,
      'https://hobbyhub.example/',
    );
    expect(approved.subject).toBe('Jsi ve skupině: Volejbal Pankrác');
    expect(rejected.subject).toBe(
      'Žádost o vstup nebyla přijata: Volejbal Pankrác',
    );
    for (const message of [approved, rejected]) {
      expect(message.email.action.url).toBe(
        'https://hobbyhub.example/skupiny/g1',
      );
    }
  });
});

describe('composePromotionMessage (#104)', () => {
  it('why it came, when and where, the weekly promise and the way to switch it off', () => {
    const message = composePromotionMessage(
      {
        id: 'e1',
        title: 'Volejbal na Ladronce',
        startsAt: new Date('2026-12-05T16:00:00.000Z'),
        address: 'Ladronka, Praha 6',
      },
      'Volejbal',
      'https://hobbyhub.test',
    );
    expect(message.subject).toBe(
      'Promovaná akce podle tvých zájmů kousek od tebe: Volejbal na Ladronce',
    );
    expect(message.email.preview).toBe(
      'Promovaná akce podle tvých zájmů kousek od tebe: „Volejbal na Ladronce“, so 5. 12. v 17:00',
    );
    expect(message.email.paragraphs.join(' ')).toContain(
      'nejvýš jednou za týden',
    );
    expect(message.email.details).toEqual([
      { label: 'Termín', value: 'so 5. 12. 2026 v 17:00' },
      { label: 'Místo', value: 'Ladronka, Praha 6' },
    ]);
    expect(message.email.action).toEqual({
      label: 'Zobrazit akci',
      url: 'https://hobbyhub.test/akce/e1',
    });
  });
});

describe('composeGroupMemberRemovedMessage (#63, Figma E-01 types 16 and 17)', () => {
  const group = { id: 'g1', name: 'Florbal Praha 9' };
  const of = (
    outcome: 'removed' | 'blocked',
  ): ReturnType<typeof composeGroupMemberRemovedMessage> =>
    composeGroupMemberRemovedMessage(
      { type: 'group-member-removed', groupId: 'g1', userId: 'u1', outcome },
      group,
      'https://hobbyhub.example/',
    );

  it('a removal: they may come back, so it leads to the group', () => {
    const { subject, email } = of('removed');
    expect(subject).toBe('Už nejsi ve skupině: Florbal Praha 9');
    // the first line is the upozornění, word for word
    expect(email.preview).toBe(
      'Správa skupiny tě odebrala ze skupiny „Florbal Praha 9“.',
    );
    expect(email.paragraphs[1]).toContain(
      'přihlášky na veřejné akce zůstávají',
    );
    expect(email.action).toEqual({
      label: 'Stránka skupiny',
      url: 'https://hobbyhub.example/skupiny/g1',
    });
  });

  it('a removal while recruiting is paused promises no way back for now (QA-A081)', () => {
    const { email } = composeGroupMemberRemovedMessage(
      {
        type: 'group-member-removed',
        groupId: 'g1',
        userId: 'u1',
        outcome: 'removed',
      },
      { ...group, recruitingPaused: true },
      'https://hobbyhub.example/',
    );
    expect(email.paragraphs[1]).toContain(
      'Skupina teď nové členy nepřijímá, vrátit se můžeš na pozvánku od správce, nebo až nábor zase otevře.',
    );
    expect(email.paragraphs[1]).not.toContain('stejně jako kdokoli jiný');
    expect(of('removed').email.paragraphs[1]).toContain(
      'Do skupiny se můžeš vrátit stejně jako kdokoli jiný.',
    );
  });

  it('a block: no way back, so it leads to other groups', () => {
    const { subject, email } = of('blocked');
    expect(subject).toBe('Zablokování ve skupině: Florbal Praha 9');
    expect(email.preview).toBe(
      'Správa skupiny „Florbal Praha 9“ tě zablokovala. Akce skupiny už neuvidíš.',
    );
    expect(email.paragraphs[1]).toContain(
      'nemůžeš přidat ani požádat o členství',
    );
    expect(email.action).toEqual({
      label: 'Najít jinou skupinu',
      url: 'https://hobbyhub.example/skupiny',
    });
  });
});

describe('composeGroupDeactivatedMessage (#463, Figma E-01 type 10)', () => {
  it('says the group is no longer active and points to other groups', () => {
    const message = composeGroupDeactivatedMessage(
      { id: 'g1', name: 'Volejbal Pankrác' },
      'https://hobbyhub.example/',
    );
    expect(message).toEqual({
      subject: 'Skupina už není aktivní: Volejbal Pankrác',
      email: {
        preview: 'Skupina „Volejbal Pankrác“ už není aktivní.',
        heading: 'Skupina už není aktivní',
        paragraphs: [
          'Skupina „Volejbal Pankrác“ je deaktivovaná. Její nadcházející akce se ruší, proběhlé zůstanou v historii.',
        ],
        details: [],
        quote: null,
        action: {
          label: 'Najít jinou skupinu',
          url: 'https://hobbyhub.example/skupiny',
        },
      },
    });
  });
});
