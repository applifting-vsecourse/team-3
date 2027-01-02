import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaService } from '@/core/prisma/prisma.service';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { seedAccounts } from './content-rows';
import { SEED_PHOTOS_VERSION, seedPhotos } from './seed-photos';

const petra = {
  userId: 'u-petra',
  username: 'petra.novakova',
  created: false,
};

const setup = (options: {
  done: boolean;
  photo?: string | null;
}): DeepMockProxy<PrismaService> => {
  const prisma = mockDeep<PrismaService>();
  prisma.seedState.findUnique.mockResolvedValue(
    (options.done ? { version: SEED_PHOTOS_VERSION } : null) as never,
  );
  prisma.user.findUnique.mockResolvedValue({
    photoImageKey: options.photo ?? null,
  } as never);
  prisma.uploadedImage.create.mockResolvedValue({ key: 'new-key' } as never);
  prisma.user.updateMany.mockResolvedValue({ count: 1 });
  prisma.$transaction.mockImplementation(((
    run: (tx: PrismaService) => Promise<unknown>,
  ) => run(prisma)) as never);
  return prisma;
};

describe('seedPhotos', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  it('gives an account without a photo its own, and remembers the set was handed out', async () => {
    const prisma = setup({ done: false });
    await seedPhotos(prisma, [petra]);
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'u-petra', photoImageKey: null },
      data: { photoImageKey: 'new-key' },
    });
    expect(prisma.seedState.upsert).toHaveBeenCalledTimes(1);
  });

  it('adds the new portraits to existing accounts when upgrading from v1', async () => {
    const prisma = setup({ done: false });
    prisma.seedState.findUnique.mockResolvedValue({ version: 1 } as never);
    const usernames = [
      'petr.holub',
      'ladislav.novotny',
      'ivan.petrov',
      'ondrej.kratochvil',
      'filip.hanak',
      'simona.vackova',
      'daniel.pavlik',
      'lukas.hruby',
      'lenka.sindelarova',
    ];
    const accounts = usernames.map((username) => ({
      userId: `u-${username}`,
      username,
      created: false,
    }));
    await seedPhotos(prisma, accounts);
    expect(prisma.user.updateMany).toHaveBeenCalledTimes(accounts.length);
    expect(prisma.seedState.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { version: SEED_PHOTOS_VERSION } }),
    );
  });

  it('never replaces a photo the account already has', async () => {
    const prisma = setup({ done: false, photo: 'their-own' });
    await seedPhotos(prisma, [petra]);
    expect(prisma.uploadedImage.create).not.toHaveBeenCalled();
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('leaves nothing behind when someone uploads their own at the same moment', async () => {
    const prisma = setup({ done: false });
    prisma.user.updateMany.mockResolvedValue({ count: 0 });
    await seedPhotos(prisma, [petra]);
    expect(prisma.uploadedImage.delete).toHaveBeenCalledWith({
      where: { key: 'new-key' },
    });
  });

  it('once handed out, a removed photo stays removed; only a new account gets one', async () => {
    const prisma = setup({ done: true });
    await seedPhotos(prisma, [petra]);
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
    await seedPhotos(prisma, [{ ...petra, created: true }]);
    expect(prisma.user.updateMany).toHaveBeenCalledTimes(1);
    expect(prisma.seedState.upsert).not.toHaveBeenCalled();
  });

  it('an account without a file is skipped', async () => {
    const prisma = setup({ done: false });
    await seedPhotos(prisma, [{ ...petra, username: 'nobody.here' }]);
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('every file belongs to a demo account', () => {
    const usernames = new Set(seedAccounts.map(({ username }) => username));
    const files = readdirSync(join(__dirname, '../photos'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(usernames).toContain(file.replace(/\.webp$/, ''));
    }
  });
});
