import {
  NAMES_IN_PROFILE,
  personNames,
  rejectInvalidNames,
  trimSavedName,
} from './name-policy';

// better-auth is ESM-only, which Jest can't load: the error is a plain class
// keeping what it was given.
jest.mock('better-auth/api', () => ({
  APIError: {
    from: (status: string, body: { code: string; message: string }): Error =>
      Object.assign(new Error(body.message), { status, body }),
  },
}));

const signUp = {
  name: 'Jana Malá',
  firstName: 'Jana',
  lastName: 'Malá',
  nickname: 'Janča',
  email: 'jana@example.com',
};

describe('rejectInvalidNames (#153, #346)', () => {
  it('refuses a first name with < at sign-up with 400 INVALID_NAME, saying why', async () => {
    await expect(
      rejectInvalidNames({
        path: '/sign-up/email',
        body: { ...signUp, firstName: '<b>Jana</b>' },
      }),
    ).rejects.toMatchObject({
      status: 'BAD_REQUEST',
      body: {
        code: 'INVALID_NAME',
        message: expect.stringMatching(/^Znak „<“ do jména nepatří/),
      },
    });
  });

  it('checks the surname and the nickname, each with its own message', async () => {
    await expect(
      rejectInvalidNames({
        path: '/sign-up/email',
        body: { ...signUp, lastName: 'M' },
      }),
    ).rejects.toMatchObject({
      body: { message: 'Příjmení musí mít aspoň 2 znaky.' },
    });
    await expect(
      rejectInvalidNames({
        path: '/sign-up/email',
        body: { ...signUp, nickname: 'Jana <3' },
      }),
    ).rejects.toMatchObject({
      body: { message: expect.stringMatching(/^Znak „<“ do přezdívky/) },
    });
  });

  it('refuses a sign-up without a first name, surname or nickname, even straight through the API', async () => {
    for (const field of ['firstName', 'lastName', 'nickname'] as const) {
      const body: Record<string, unknown> = { ...signUp };
      delete body[field];
      await expect(
        rejectInvalidNames({ path: '/sign-up/email', body }),
      ).rejects.toMatchObject({
        body: {
          code: 'INVALID_NAME',
          message: 'Vyplň jméno, příjmení a přezdívku.',
        },
      });
    }
  });

  it('lets a proper sign-up through: name made of a long first name and surname is not checked on its own', async () => {
    await expect(
      rejectInvalidNames({
        path: '/sign-up/email',
        body: {
          ...signUp,
          name: `${'a'.repeat(60)} ${'b'.repeat(60)}`,
          firstName: 'a'.repeat(60),
          lastName: 'b'.repeat(60),
          nickname: 'Péťa_92',
        },
      }),
    ).resolves.toBeUndefined();
  });

  it('refuses names in update-user: the profile changes them and keeps name in step', async () => {
    for (const field of ['name', 'firstName', 'lastName', 'nickname']) {
      await expect(
        rejectInvalidNames({ path: '/update-user', body: { [field]: 'Jana' } }),
      ).rejects.toMatchObject({
        body: { code: 'INVALID_NAME', message: NAMES_IN_PROFILE },
      });
    }
    await expect(
      rejectInvalidNames({ path: '/update-user', body: { image: null } }),
    ).resolves.toBeUndefined();
  });

  it('leaves other endpoints alone', async () => {
    await expect(
      rejectInvalidNames({ path: '/sign-in/email', body: { name: '<>' } }),
    ).resolves.toBeUndefined();
  });
});

describe('personNames (#346)', () => {
  it('makes name of a sign-up from its first name and surname, trimmed', () => {
    expect(
      personNames({
        name: 'whatever the client sent',
        firstName: ' Jana ',
        lastName: ' Malá ',
        nickname: ' Janča ',
      }),
    ).toEqual({
      name: 'Jana Malá',
      firstName: 'Jana',
      lastName: 'Malá',
      nickname: 'Janča',
    });
  });

  it('gives an account from Google its first name as the nickname', () => {
    expect(
      personNames({ name: 'Jan Novák', firstName: 'Jan', lastName: 'Novák' }),
    ).toEqual({
      name: 'Jan Novák',
      firstName: 'Jan',
      lastName: 'Novák',
      nickname: 'Jan',
    });
  });

  it('splits a name alone: first word the first name, the rest the surname', () => {
    expect(personNames({ name: ' Anna Marie Nová ' })).toEqual({
      name: 'Anna Marie Nová',
      firstName: 'Anna',
      lastName: 'Marie Nová',
      nickname: 'Anna',
    });
    expect(personNames({ name: 'Bez jména' })).toEqual({
      name: 'Bez jména',
      firstName: 'Bez jména',
      lastName: '',
      nickname: 'Bez jména',
    });
  });

  it('leaves data without any name alone', () => {
    expect(personNames({ email: 'x@example.com' } as never)).toBeUndefined();
  });
});

describe('trimSavedName (#199)', () => {
  it('saves the name without the spaces around it', async () => {
    await expect(trimSavedName({ name: '  Jana Malá ' })).resolves.toEqual({
      data: { name: 'Jana Malá' },
    });
  });

  it('keeps the spaces inside the name', async () => {
    await expect(trimSavedName({ name: ' Anna Marie Nová ' })).resolves.toEqual(
      { data: { name: 'Anna Marie Nová' } },
    );
  });

  it('changes nothing when there is nothing to trim or no name', async () => {
    await expect(trimSavedName({ name: 'Jana' })).resolves.toBeUndefined();
    await expect(trimSavedName({})).resolves.toBeUndefined();
  });
});

describe('a first name of spaces alone (#199)', () => {
  it('is refused like an empty one at sign-up', async () => {
    for (const firstName of ['', '   ']) {
      await expect(
        rejectInvalidNames({
          path: '/sign-up/email',
          body: { ...signUp, firstName },
        }),
      ).rejects.toMatchObject({
        body: {
          code: 'INVALID_NAME',
          message: 'Jméno musí mít aspoň 2 znaky.',
        },
      });
    }
  });
});
