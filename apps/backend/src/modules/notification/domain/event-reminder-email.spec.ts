import { text } from 'node:stream/consumers';
import { EventNotificationEmail } from '@/core/email/templates/event-notification';
import { reminderEvent } from '@/modules/notification/testing/event-reminder.fixture';
import * as React from 'react';
import { prerenderToNodeStream } from 'react-dom/static';
import {
  composeOrganizerOverview,
  composeOrganizerReminder,
  composeParticipantReminder,
} from './event-reminder';

const now = new Date('2026-11-27T18:00:00Z');
const render = async (
  email: React.ComponentProps<typeof EventNotificationEmail>,
): Promise<string> => {
  const { prelude } = await prerenderToNodeStream(
    React.createElement(EventNotificationEmail, email),
  );
  return text(prelude);
};

describe('rendered reminders before an event', () => {
  it('the participant reminder links the event and escapes its title', async () => {
    const event = { ...reminderEvent(), title: '<script>alert(1)</script>' };
    const { email } = composeParticipantReminder(
      event,
      now,
      'https://hobbyhub.test',
    );
    const html = await render(email);
    expect(html).toContain('lang="cs"');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>');
    // the button and the invitation to share it (#552), then the copyable link
    expect(
      html.split('href="https://hobbyhub.test/akce/event-1"'),
    ).toHaveLength(3);
    expect(html).toContain('Chceš na akci jít i s kamarádem? Pozvi ho.');
    expect(html).toContain('>https://hobbyhub.test/akce/event-1<');
    expect(html).toContain('Herna Karlín, Praha');
  });

  it('the organizer overview has the event link and „Zrušit akci“ to the detail', async () => {
    const { email } = composeOrganizerOverview(
      reminderEvent(),
      now,
      'https://hobbyhub.test',
      false,
    );
    const html = await render(email);
    expect(html).toContain('Do minima chybí 2 lidé');
    expect(html).toContain('href="https://hobbyhub.test/akce/event-1"');
    expect(html).toContain('Sdílet odkaz');
    // Zrušit is in the detail's action panel, not in „Správa akce“ (review #568)
    expect(html).not.toContain('#sprava');
    expect(html).toContain('Zrušit akci');
    expect(html).not.toContain('Topovat');
  });

  it('„Zítra pořádáš“ shows the occupancy and links the event and its management (#552)', async () => {
    const { email } = composeOrganizerReminder(
      { ...reminderEvent(), minParticipants: 2 },
      now,
      'https://hobbyhub.test',
    );
    const html = await render(email);
    expect(html).toContain('Zítra pořádáš: Večer u deskovek');
    expect(html).toContain('2 z 8');
    expect(html).toContain('href="https://hobbyhub.test/akce/event-1"');
    expect(html).toContain('href="https://hobbyhub.test/akce/event-1#sprava"');
    expect(html).not.toContain('chybí');
  });

  it('the organizer reminder links the waiting requests (#465)', async () => {
    const { email } = composeOrganizerOverview(
      { ...reminderEvent(), pendingRequests: 2 },
      now,
      'https://hobbyhub.test',
      false,
    );
    const html = await render(email);
    expect(html).toContain('Čekající žádosti');
    expect(html).toContain('href="https://hobbyhub.test/akce/event-1#zadosti"');
    expect(html).toContain('Vyřídit žádosti');
  });
});
