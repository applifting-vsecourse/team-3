import { EventsService } from '@/modules/event/services/events.service';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { Config } from '@/shared/config/config.service';
import { NotFoundException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { mock } from 'jest-mock-extended';
import { EventsController } from './events.controller';

// as in events.controller.spec.ts: neither may load better-auth under Jest
jest.mock('@/shared/auth/utils/get-session-from-request', () => ({
  getSessionFromRequest: jest.fn(),
}));
jest.mock('@/shared/auth/providers/better-auth.provider', () => ({
  InjectBetterAuth: (): void => undefined,
}));
// the limits need their storage, this is about the headers
jest.mock('@/shared/rate-limit/rate-limit.guards', () => {
  class Open {
    canActivate(): boolean {
      return true;
    }
  }
  return new Proxy({}, { get: () => Open });
});

describe('GET /events/:id/preview-image over HTTP: what caches may keep', () => {
  const events = mock<EventsService>();
  let app: INestApplication;
  let url: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [EventsController],
      providers: [
        { provide: EventsService, useValue: events },
        { provide: Config, useValue: { frontendUrl: 'https://hobbyhub.test' } },
        { provide: PersonNameService, useValue: {} },
      ],
    })
      .useMocker(() => ({}))
      .compile();
    app = module.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    url = `${await app.getUrl()}/events/e1/preview-image`;
  });
  afterAll(() => app.close());

  it.each([
    ['the picture for 10 minutes', true, 'public, max-age=600'],
    ['a makeshift one not at all', false, 'no-store'],
  ])('%s', async (_, keep, cacheControl) => {
    events.getLinkPreviewImage.mockResolvedValue({
      bytes: Buffer.from('jpeg'),
      keep,
    });

    const response = await fetch(url);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/jpeg');
    expect(response.headers.get('cache-control')).toBe(cacheControl);
    await expect(response.text()).resolves.toBe('jpeg');
  });

  it.each([
    ['a 404', new NotFoundException(), 404],
    ['a failed drawing', new Error('sharp'), 500],
  ])(
    '%s not at all, and the picture once it works',
    async (_, error, status) => {
      events.getLinkPreviewImage.mockRejectedValueOnce(error);

      const failed = await fetch(url);
      expect(failed.status).toBe(status);
      expect(failed.headers.get('cache-control')).toBe('no-store');

      events.getLinkPreviewImage.mockResolvedValue({
        bytes: Buffer.from('jpeg'),
        keep: true,
      });
      const next = await fetch(url);
      expect(next.status).toBe(200);
      expect(next.headers.get('cache-control')).toBe('public, max-age=600');
    },
  );
});
