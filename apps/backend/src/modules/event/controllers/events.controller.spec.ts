import { EventsService } from '@/modules/event/services/events.service';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { Config } from '@/shared/config/config.service';
import { PublicReadThrottlerGuard } from '@/shared/rate-limit/rate-limit.guards';
import {
  ArgumentMetadata,
  BadRequestException,
  PipeTransform,
} from '@nestjs/common';
import {
  GUARDS_METADATA,
  HEADERS_METADATA,
  PIPES_METADATA,
} from '@nestjs/common/constants';
import { mock } from 'jest-mock-extended';
import { CancelEventDto } from './dto/cancel-event.dto';
import { EventsController } from './events.controller';

// Factories, so neither better-auth's ESM-only node entry nor the provider's
// e-mail templates are loaded under Jest.
jest.mock('@/shared/auth/utils/get-session-from-request', () => ({
  getSessionFromRequest: jest.fn(),
}));
jest.mock('@/shared/auth/providers/better-auth.provider', () => ({
  InjectBetterAuth: (): void => undefined,
}));

// review #380: the cancel reason is checked on the server like the
// superadmin's deactivation — trimmed, and blanks are 400
describe("EventsController: the cancel reason through the controller's pipe", () => {
  const pipe = (): PipeTransform => {
    const pipes = Reflect.getMetadata(PIPES_METADATA, EventsController) as
      PipeTransform[] | undefined;
    expect(pipes).toHaveLength(1);
    return pipes![0]!;
  };
  const body: ArgumentMetadata = { type: 'body', metatype: CancelEventDto };

  it('trims the reason', async () => {
    await expect(
      pipe().transform({ reason: '  Herna má zavřeno.  ' }, body),
    ).resolves.toEqual({ reason: 'Herna má zavřeno.' });
  });

  it.each(['', '   '])('a blank reason (%j) is 400', async (reason) => {
    await expect(
      Promise.resolve(pipe().transform({ reason }, body)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('500 characters count after the trim', async () => {
    await expect(
      pipe().transform({ reason: ` ${'x'.repeat(500)} ` }, body),
    ).resolves.toEqual({ reason: 'x'.repeat(500) });
    await expect(
      Promise.resolve(pipe().transform({ reason: 'x'.repeat(501) }, body)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('EventsController: the link preview (#511)', () => {
  it('is HTML for the configured origin, cached for 10 minutes, with the public-read limit', async () => {
    const events = mock<EventsService>();
    events.getLinkPreview.mockResolvedValue('<!doctype html>');
    const config = { frontendUrl: 'https://hobbyhub.test' } as Config;
    const handler = EventsController.prototype.preview;

    await expect(
      new EventsController(events, config, mock<PersonNameService>()).preview(
        'e1',
      ),
    ).resolves.toBe('<!doctype html>');
    expect(events.getLinkPreview).toHaveBeenCalledWith(
      'e1',
      'https://hobbyhub.test',
    );
    expect(Reflect.getMetadata(HEADERS_METADATA, handler)).toEqual(
      expect.arrayContaining([
        { name: 'Content-Type', value: 'text/html; charset=utf-8' },
        { name: 'Cache-Control', value: 'public, max-age=600' },
      ]),
    );
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toEqual([
      PublicReadThrottlerGuard,
    ]);
  });
});
