import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { UpdateEmailPreferencesDto } from './email-preferences.dto';

// the controller's pipe on PATCH /api/notifications/email-preferences
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});
const check = (value: unknown): Promise<unknown> =>
  pipe.transform(value, { type: 'body', metatype: UpdateEmailPreferencesDto });

describe('UpdateEmailPreferencesDto (PO-13)', () => {
  it('takes any subset of the four switches', async () => {
    await expect(check({})).resolves.toEqual({});
    await expect(
      check({ emailReminders: false, emailMessages: true }),
    ).resolves.toEqual({ emailReminders: false, emailMessages: true });
  });

  it.each([
    { emailReminders: 'false' },
    { emailRequests: 0 },
    { emailEventUpdates: null },
    { emailVerified: false },
    { userId: 'someone-else', emailMessages: false },
  ])('rejects %j', async (body) => {
    await expect(check(body)).rejects.toBeInstanceOf(BadRequestException);
  });
});
