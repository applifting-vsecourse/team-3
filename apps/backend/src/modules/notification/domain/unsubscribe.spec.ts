import {
  personalUnsubscribe,
  readUnsubscribe,
  signUnsubscribe,
  UNSUBSCRIBE_LINK_SLOT,
  unsubscribeSlotOf,
} from './unsubscribe';

const config = {
  frontendUrl: 'https://hobbyhub.example',
  backendUrl: 'https://hobbyhub.example',
  betterAuthSecret: 'test-secret-that-is-long-enough',
};

describe('one-click unsubscribe (QA-A059)', () => {
  it('reads back only what it signed', () => {
    const token = signUnsubscribe(
      { userId: 'cmuser1', group: 'emailRecommendations' },
      config.betterAuthSecret,
    );

    expect(readUnsubscribe(token, config.betterAuthSecret)).toEqual({
      userId: 'cmuser1',
      group: 'emailRecommendations',
    });
    // another secret, another user, another switch, a cut or longer token
    expect(readUnsubscribe(token, 'another-secret')).toBeNull();
    expect(
      readUnsubscribe(
        token.replace('cmuser1', 'cmuser2'),
        config.betterAuthSecret,
      ),
    ).toBeNull();
    expect(
      readUnsubscribe(
        token.replace('emailRecommendations', 'emailReminders'),
        config.betterAuthSecret,
      ),
    ).toBeNull();
    expect(
      readUnsubscribe(token.slice(0, -1), config.betterAuthSecret),
    ).toBeNull();
    expect(readUnsubscribe(`${token}.x`, config.betterAuthSecret)).toBeNull();
  });

  it('knows no switch it does not have', () => {
    const token = signUnsubscribe(
      { userId: 'u1', group: 'emailReminders' },
      config.betterAuthSecret,
    ).replace('emailReminders', 'role');

    expect(readUnsubscribe(token, config.betterAuthSecret)).toBeNull();
    expect(readUnsubscribe('', config.betterAuthSecret)).toBeNull();
  });

  it("gives each recipient their own link and the mail client's headers", () => {
    const html = `<a href="${UNSUBSCRIBE_LINK_SLOT}">Odhlásit tyhle e-maily</a>`;

    const mail = personalUnsubscribe(html, 'event-promoted', 'u1', config);

    const token = signUnsubscribe(
      { userId: 'u1', group: 'emailRecommendations' },
      config.betterAuthSecret,
    );
    expect(mail.html).toBe(
      `<a href="https://hobbyhub.example/odhlasit-emaily/${token}">Odhlásit tyhle e-maily</a>`,
    );
    expect(mail.headers).toEqual({
      'List-Unsubscribe': `<https://hobbyhub.example/api/email-unsubscribe/${token}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    });
  });

  it('leaves an e-mail no switch turns off as it is', () => {
    expect(unsubscribeSlotOf('event-hidden')).toBeUndefined();
    expect(unsubscribeSlotOf('event-cancelled')).toBe(UNSUBSCRIBE_LINK_SLOT);
    expect(
      personalUnsubscribe('<p>x</p>', 'event-hidden', 'u1', config),
    ).toEqual({
      html: '<p>x</p>',
    });
  });
});
