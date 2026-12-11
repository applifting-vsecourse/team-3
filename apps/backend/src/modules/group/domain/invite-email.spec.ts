import { composeGroupInviteEmail } from './invite-email';

describe('composeGroupInviteEmail (#352, #742)', () => {
  const message = composeGroupInviteEmail({
    inviterNickname: 'Jana N.',
    groupName: 'Volejbal Letná',
    activityName: 'Volejbal',
    localityName: 'Praha 7',
    url: 'https://hobbyhub.test/pozvanka-do-skupiny/abc',
    expiresAt: new Date('2026-12-19T12:00:00.000Z'),
  });

  it('says who invites where, by the nickname', () => {
    expect(message.subject).toBe('Jana N. tě zve do skupiny Volejbal Letná');
    expect(message.email.paragraphs[0]).toBe(
      'Jana N. tě zve do skupiny Volejbal Letná na HobbyHubu.',
    );
  });

  it('leads to the invite and says until when it is valid, in Prague time', () => {
    expect(message.email.action).toEqual({
      label: 'Přidat se do skupiny',
      url: 'https://hobbyhub.test/pozvanka-do-skupiny/abc',
    });
    expect(message.email.details).toContainEqual({
      label: 'Pozvánka platí do',
      value: 'so 19. 12. 2026 v 13:00',
    });
  });

  it('is not tied to the address: any account may use it, once (PO 6. 12.)', () => {
    expect(message.email.paragraphs[1]).toBe(
      'Přes odkaz se přidáš rovnou, bez schvalování. Když ještě nemáš účet, cestou se zaregistruješ. Odkaz jde použít jen jednou.',
    );
    expect(message.email.paragraphs.join(' ')).not.toMatch(/adres/);
  });

  it('has no e-mail settings link: the recipient may have no account', () => {
    expect(message.email.settingsUrl).toBeUndefined();
  });
});
