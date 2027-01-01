import type { EmailService } from '@/core/email/interfaces/email-service.interface';
import { BackgroundWork } from '@/core/shutdown/background-work';
import type {
  RecapDeliveryRepository,
  RecapRecipient,
} from '@/modules/recap/repositories/recap-delivery.repository';
import type { Config } from '@/shared/config/config.service';
import { mock } from 'jest-mock-extended';
import { RecapDeliveryService } from './recap-delivery.service';
import type { Recap, RecapService } from './recap.service';

// react-email's render needs react-dom loaded dynamically, which jest can't;
// the „html“ here is the props as JSON, as in the notification tests
jest.mock('@/core/email/render', () => ({
  renderEmail: jest.fn(async (_component: unknown, props: unknown) =>
    JSON.stringify(props),
  ),
}));

const first = () => new Date('2026-12-01T08:00:00Z');
const recap = {
  period: '2026-11',
  numbers: { events: 2, hours: 4, activities: 1 },
  crew: { friends: [], others: 3, newPeople: 1 },
  missed: { count: 0, events: [] },
  organizing: null,
  next: [],
} as unknown as Recap;

const setup = () => {
  const repository = mock<RecapDeliveryRepository>();
  const pages: Record<string, RecapRecipient[]> = {
    '': [
      { id: 'u1', emailRecap: true },
      { id: 'u2', emailRecap: false },
    ],
    u2: [{ id: 'u3', emailRecap: false }],
  };
  repository.findRecipients.mockImplementation((_period, after) =>
    Promise.resolve(pages[after ?? ''] ?? []),
  );
  repository.findWaiting.mockImplementation((_period, ids) =>
    Promise.resolve(ids),
  );
  repository.findAddress.mockImplementation((_period, id) =>
    Promise.resolve(`${id}@example.com`),
  );
  repository.claimEmail.mockResolvedValue('claim');
  repository.markSent.mockResolvedValue();
  repository.release.mockResolvedValue();
  const recaps = mock<RecapService>();
  recaps.recap.mockResolvedValue(recap);
  const email = mock<EmailService>();
  const config = {
    frontendUrl: 'https://hobbyhub.test',
    backendUrl: 'https://hobbyhub.test',
    betterAuthSecret: 'secret',
  } as Config;
  return {
    pages,
    repository,
    recaps,
    email,
    service: new RecapDeliveryService(
      repository,
      recaps,
      email,
      config,
      new BackgroundWork(),
    ),
  };
};

describe('RecapDeliveryService', () => {
  it('on the 1st tells everyone in the app and e-mails who wants it', async () => {
    const { repository, email, service } = setup();
    await service.run(first);

    expect(repository.notify).toHaveBeenCalledWith(
      '2026-11',
      ['u1', 'u2'],
      first(),
    );
    expect(email.sendEmail).toHaveBeenCalledTimes(1);
    expect(email.sendEmail).toHaveBeenCalledWith(
      'u1@example.com',
      'Tvůj listopad v kostce',
      expect.stringContaining('/mesic-v-kostce/2026-11'),
      expect.anything(),
    );
    // the second page's upozornění went before the first page's e-mail
    expect(repository.notify).toHaveBeenCalledTimes(2);
    expect(repository.notify.mock.invocationCallOrder[1]).toBeLessThan(
      email.sendEmail.mock.invocationCallOrder[0],
    );
    expect(repository.markSent).toHaveBeenCalled();
  });

  it('does nothing the rest of the month', async () => {
    const { repository, service } = setup();
    await service.run(() => new Date('2026-12-15T08:00:00Z'));
    expect(repository.findRecipients).not.toHaveBeenCalled();
  });

  it('who has the e-mail already gets no other', async () => {
    const { repository, recaps, email, service } = setup();
    repository.claimEmail.mockResolvedValue(null);
    await service.run(first);
    expect(recaps.recap).not.toHaveBeenCalled();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('a failed send is let go for the next try', async () => {
    const { repository, email, service } = setup();
    email.sendEmail.mockRejectedValue(new Error('provider down'));
    await service.run(first);
    expect(repository.release).toHaveBeenCalledWith(
      'month-recap:2026-11:u1',
      'claim',
    );
    expect(repository.markSent).not.toHaveBeenCalled();
  });

  describe('changes made while the ones before are being sent', () => {
    const slowly = async (
      change: (addresses: Map<string, string | null>) => void,
    ): Promise<ReturnType<typeof setup>> => {
      const made = setup();
      made.pages[''] = [
        { id: 'u1', emailRecap: true },
        { id: 'u2', emailRecap: true },
      ];
      const addresses = new Map<string, string | null>([
        ['u1', 'u1@example.com'],
        ['u2', 'old@example.com'],
      ]);
      made.repository.findAddress.mockImplementation((_period, id) =>
        Promise.resolve(addresses.get(id) ?? null),
      );
      let accept: () => void = jest.fn();
      let reached: () => void = jest.fn();
      const isSending = new Promise<void>((resolve) => (reached = resolve));
      made.email.sendEmail.mockImplementationOnce(() => {
        reached();
        return new Promise<void>((resolve) => (accept = resolve));
      });
      const running = made.service.run(first);
      await isSending;
      change(addresses);
      accept();
      await running;
      return made;
    };
    const sentTo = ({ email }: ReturnType<typeof setup>): string[] =>
      email.sendEmail.mock.calls.map(([to]) => to);

    it('sends to the new address, never to the old one', async () => {
      const made = await slowly((addresses) =>
        addresses.set('u2', 'new@example.com'),
      );
      expect(sentTo(made)).toEqual(['u1@example.com', 'new@example.com']);
    });

    it('sends nothing to who turned it off, was blocked or left, and lets the claim go', async () => {
      const made = await slowly((addresses) => addresses.set('u2', null));
      expect(sentTo(made)).toEqual(['u1@example.com']);
      expect(made.repository.release).toHaveBeenCalledWith(
        'month-recap:2026-11:u2',
        'claim',
      );
      expect(made.repository.markSent).toHaveBeenCalledTimes(1);
    });
  });

  it('a later tick claims only what is left, also past a page that is done', async () => {
    const { pages, repository, email, service } = setup();
    pages.u2 = [{ id: 'u3', emailRecap: true }];
    repository.findWaiting.mockImplementation((_period, ids) =>
      Promise.resolve(ids.filter((id) => id === 'u3')),
    );
    await service.run(first);
    expect(repository.claimEmail.mock.calls.map(([, id]) => id)).toEqual([
      'u3',
    ]);
    expect(email.sendEmail).toHaveBeenCalledTimes(1);
  });
});
