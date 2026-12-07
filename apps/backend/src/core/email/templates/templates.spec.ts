import { text } from 'node:stream/consumers';
import * as React from 'react';
import { prerenderToNodeStream } from 'react-dom/static';
import { ConfirmEmailChange } from './confirm-email-change';
import { EventNotificationEmail } from './event-notification';
import { ResetPassword } from './reset-password';
import { VerifyEmail } from './verify-email';

// What the user reads: Czech with „ty“ like the app (DESIGN.md › Copy), the link
// both as the button and as text, and the brand colour on the button.
// react-email's own render imports react-dom dynamically, which jest can't
// without --experimental-vm-modules; prerendering the same tree waits for its
// Tailwind the same way.
const markup = async <TProps extends object>(
  Component: React.ComponentType<TProps>,
  props: TProps,
): Promise<string> => {
  const { prelude } = await prerenderToNodeStream(
    React.createElement(Component, props),
  );
  return text(prelude);
};

describe('account e-mails', () => {
  it('the verification e-mail is Czech and carries the link', async () => {
    const html = await markup(VerifyEmail, {
      url: 'https://api.example/verify?token=abc',
    });

    expect(html).toContain('<html dir="ltr" lang="cs">');
    expect(html).not.toContain('lang="en"');
    expect(html).toContain('Vítej v HobbyHubu');
    expect(html).toContain('Ověřit e-mail');
    expect(html).toContain('Platí 24 hodin.');
    expect(
      html.match(/https:\/\/api\.example\/verify\?token=abc/g),
    ).toHaveLength(2);
    // --primary (#b9f53c) as Tailwind inlines it
    expect(html).toContain('background-color:rgb(185,245,60)');
    expect(html).not.toMatch(/Verify|Welcome/);
  });

  it('the reset e-mail is Czech and carries the link', async () => {
    const html = await markup(ResetPassword, {
      url: 'https://hobbyhub.example/reset-password?token=t0k3n',
    });

    expect(html).toContain('<html dir="ltr" lang="cs">');
    expect(html).not.toContain('lang="en"');
    expect(html).toContain('Ahoj, přišla nám žádost o nové heslo');
    expect(html).toContain('Nastavit nové heslo');
    expect(html).toContain('Platí hodinu.');
    expect(
      html.match(/https:\/\/hobbyhub\.example\/reset-password\?token=t0k3n/g),
    ).toHaveLength(2);
    expect(html).toContain('background-color:rgb(185,245,60)');
    expect(html).not.toMatch(/Reset your password|Hi /);
  });
});

describe('changing the e-mail (QA-A291)', () => {
  it('asks the current address before anything changes', async () => {
    const html = await markup(ConfirmEmailChange, {
      newEmail: 'novy@example.com',
      url: 'https://api.example/verify?token=c',
    });

    expect(html).toContain('Změnit e-mail?');
    expect(html).toContain('novy@example.com');
    expect(html).toContain('Potvrdit změnu');
    expect(html).toContain('href="https://api.example/verify?token=c"');
    expect(html).toContain('změň heslo');
  });

  it('the new address is told it is a change, not a sign-up', async () => {
    const html = await markup(VerifyEmail, {
      url: 'https://api.example/verify',
      isNewAddress: true,
    });

    expect(html).toContain('Potvrď novou adresu');
    expect(html).not.toContain('Vítej');
  });
});

describe('the shared layout (B-040)', () => {
  it('frames every e-mail with the brand on top and a footer', async () => {
    const html = [
      await markup(VerifyEmail, { url: 'https://api.example/verify' }),
      await markup(ResetPassword, { url: 'https://hobbyhub.example/reset' }),
      await markup(EventNotificationEmail, notification()),
    ];

    for (const mail of html) {
      expect(mail).toContain('>HobbyHub</p>');
      expect(mail).toContain('Tenhle e-mail ti poslal HobbyHub.');
      expect(mail).toContain('<html dir="ltr" lang="cs">');
    }
  });

  // PO-13, review #553: only the e-mails the switches can turn off
  it('links „Nastavení e-mailů“ in a notification, never in verification or password e-mails', async () => {
    const settings = 'https://hobbyhub.example/profil/nastaveni';
    const withLink = await markup(
      EventNotificationEmail,
      notification({ settingsUrl: settings }),
    );
    const accountMails = [
      await markup(VerifyEmail, { url: 'https://api.example/verify' }),
      await markup(ResetPassword, { url: 'https://hobbyhub.example/reset' }),
    ];

    expect(withLink).toContain('Nastavení e-mailů');
    expect(withLink).toContain(`href="${settings}"`);
    for (const mail of accountMails) {
      expect(mail).not.toContain('Nastavení e-mailů');
      expect(mail).not.toContain('/profil/nastaveni');
    }
  });

  it('links „Odhlásit tyhle e-maily“ where the service gives the slot (QA-A059)', async () => {
    const slot = 'https://odhlaseni.invalid/hobbyhub';
    const mail = await markup(
      EventNotificationEmail,
      notification({
        unsubscribeUrl: slot,
        settingsUrl: 'https://hobbyhub.example/profil/nastaveni',
      }),
    );

    expect(mail).toContain('Odhlásit tyhle e-maily');
    // the slot survives rendering as it is, so each recipient's link can replace it
    expect(mail).toContain(`href="${slot}"`);
    expect(await markup(EventNotificationEmail, notification())).not.toContain(
      'Odhlásit tyhle e-maily',
    );
  });
});

const notification = (
  overrides: Partial<Parameters<typeof EventNotificationEmail>[0]> = {},
): Parameters<typeof EventNotificationEmail>[0] => ({
  preview: 'Akce „Deskovky ve středu“ byla zrušena.',
  heading: 'Akce byla zrušena',
  paragraphs: ['Akce „Deskovky ve středu“ byla zrušena.'],
  details: [{ label: 'Termín', value: 'st 11. 11. 2026 v 18:00' }],
  quote: { label: 'Důvod zrušení', text: 'Herna má zavřeno.' },
  action: { label: 'Zobrazit akci', url: 'https://hobbyhub.example/akce/e1' },
  ...overrides,
});

describe('the e-mail about an event (#177)', () => {
  it('is Czech, has the button and the same link as text, and the brand colour', async () => {
    const html = await markup(EventNotificationEmail, notification());

    expect(html).toContain('lang="cs"');
    expect(html).toContain('Akce byla zrušena');
    expect(html).toContain('Zobrazit akci');
    expect(html).toContain('<strong>Termín:</strong>');
    expect(html).toContain('st 11. 11. 2026 v 18:00');
    expect(html.match(/https:\/\/hobbyhub\.example\/akce\/e1/g)).toHaveLength(
      2,
    );
    expect(html).toContain('background-color:rgb(185,245,60)');
  });

  it('quotes what somebody wrote, escaped, and leaves the box out without it', async () => {
    const withQuote = await markup(
      EventNotificationEmail,
      notification({
        quote: {
          label: 'Zpráva k žádosti',
          text: '<script>alert(1)</script> Ahoj',
        },
      }),
    );
    const without = await markup(
      EventNotificationEmail,
      notification({ quote: null }),
    );

    expect(withQuote).toContain('Zpráva k žádosti');
    expect(withQuote).toContain('&lt;script&gt;alert(1)&lt;/script&gt; Ahoj');
    expect(withQuote).not.toContain('<script>');
    expect(without).not.toContain('Důvod zrušení');
  });
});
