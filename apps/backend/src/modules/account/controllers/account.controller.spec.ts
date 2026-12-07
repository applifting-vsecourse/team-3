import { SignedInUserGuard } from '@/shared/auth/guards/authenticated-user.guard';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { AccountController } from './account.controller';

// only the decorators are read: neither better-auth's ESM entry nor the e-mail templates load
jest.mock('@/shared/auth/utils/get-session-from-request', () => ({
  getSessionFromRequest: jest.fn(),
}));
jest.mock('@/shared/auth/providers/better-auth.provider', () => ({
  InjectBetterAuth: (): void => undefined,
}));
jest.mock('@/shared/auth/utils/reauthentication', () => ({}));

describe('AccountController (#64)', () => {
  it('lets the owner see, download and delete the account before the age is confirmed (QA-A245)', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, AccountController)).toEqual([
      SignedInUserGuard,
    ]);
  });
});
