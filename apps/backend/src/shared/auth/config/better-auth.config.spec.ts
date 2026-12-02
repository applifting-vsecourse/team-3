import { betterAuthCoreConfig } from './better-auth.config';

// better-auth is ESM-only, which Jest can't load: only what the core config
// calls while it is built is replaced.
jest.mock('better-auth/api', () => ({
  APIError: class extends Error {},
  createAuthMiddleware: (handler: unknown): unknown => handler,
}));
jest.mock('better-auth/plugins', () => ({
  username: (): { id: string } => ({ id: 'username' }),
}));

// The hooks as BetterAuth calls them: the user's data and the endpoint context.
type UserHook = (
  user: Record<string, unknown>,
  ctx: { path?: string } | null,
) => Promise<{ data: Record<string, unknown> } | undefined | void>;
const hooks = betterAuthCoreConfig.databaseHooks?.user;
const create = hooks?.create?.before as unknown as UserHook;
const update = hooks?.update?.before as unknown as UserHook;

describe('the name BetterAuth saves (#199)', () => {
  it('returns the confirmation timestamp but does not accept it from clients', () => {
    expect(
      betterAuthCoreConfig.user?.additionalFields?.ageConfirmedAt,
    ).toMatchObject({
      type: 'date',
      input: false,
    });
  });
  it('is trimmed for an e-mail sign-up, which also gets the consent time', async () => {
    const result = await create(
      { name: '  Jana Malá  ', email: 'jana@example.com' },
      { path: '/sign-up/email' },
    );

    expect(result?.data).toEqual({
      name: 'Jana Malá',
      firstName: 'Jana',
      lastName: 'Malá',
      nickname: 'Jana',
      termsAcceptedAt: expect.any(Date),
      ageConfirmedAt: expect.any(Date),
    });
  });

  it('is trimmed for an account from Google (#154)', async () => {
    for (const path of ['/callback/:id', '/sign-in/social']) {
      const result = await create({ name: ' Jan Novák ' }, { path });
      expect(result?.data).toEqual({
        name: 'Jan Novák',
        firstName: 'Jan',
        lastName: 'Novák',
        nickname: 'Jan',
        termsAcceptedAt: expect.any(Date),
      });
    }
  });

  it('is trimmed, without the consent time, for an account made outside an endpoint', async () => {
    // e.g. straight through the adapter: BetterAuth gives no context
    const result = await create({ name: ' Jana Malá ' }, null);

    expect(result?.data).toEqual({
      name: 'Jana Malá',
      firstName: 'Jana',
      lastName: 'Malá',
      nickname: 'Jana',
    });
  });

  // #346: what the sign-up form sends wins over the name the client made
  it('takes the first name, surname and nickname of a sign-up and makes name of them', async () => {
    const result = await create(
      {
        name: 'Jana  Malá',
        firstName: ' Jana ',
        lastName: 'Malá',
        nickname: 'Janča',
        email: 'jana@example.com',
      },
      { path: '/sign-up/email' },
    );

    expect(result?.data).toMatchObject({
      name: 'Jana Malá',
      firstName: 'Jana',
      lastName: 'Malá',
      nickname: 'Janča',
    });
  });

  it('accepts the names from a sign-up and sends them back in the session', () => {
    for (const field of ['firstName', 'lastName', 'nickname']) {
      expect(
        betterAuthCoreConfig.user?.additionalFields?.[field],
      ).toMatchObject({ type: 'string', input: true });
    }
  });

  it('is trimmed when update-user changes it', async () => {
    await expect(
      update({ name: ' Jana Malá ' }, { path: '/update-user' }),
    ).resolves.toEqual({ data: { name: 'Jana Malá' } });
  });

  it('leaves an update without a name, or with a trimmed one, as it is', async () => {
    await expect(
      update({ image: null }, { path: '/update-user' }),
    ).resolves.toBeUndefined();
    await expect(
      update({ name: 'Jana Malá' }, { path: '/update-user' }),
    ).resolves.toBeUndefined();
  });

  it('is trimmed in an update outside an endpoint too', async () => {
    await expect(update({ name: ' Jana Malá ' }, null)).resolves.toEqual({
      data: { name: 'Jana Malá' },
    });
  });
});
