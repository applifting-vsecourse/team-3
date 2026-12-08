import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import { copyImage, createImage, ImageRepository } from './image.repository';

describe('ImageRepository (#77)', () => {
  it('stores the image with its small variant and the size of the stored file', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.uploadedImage.create.mockResolvedValue({ key: 'k1' } as never);
    const data = Uint8Array.from([1, 2, 3]);
    const small = Uint8Array.from([4]);

    await expect(
      createImage(prisma, { contentType: 'image/webp', data, small }),
    ).resolves.toBe('k1');
    expect(prisma.uploadedImage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { contentType: 'image/webp', data, size: 3, small },
      }),
    );
  });

  it('serves the small variant when asked for it', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.uploadedImage.findUnique.mockResolvedValue({
      contentType: 'image/webp',
      small: Uint8Array.from([4]),
    } as never);

    await expect(
      new ImageRepository(prisma).findImage('k1', 'small'),
    ).resolves.toEqual({
      contentType: 'image/webp',
      data: Uint8Array.from([4]),
      profilePhoto: false,
    });
    expect(prisma.uploadedImage.findUnique).toHaveBeenCalledWith({
      where: { key: 'k1' },
      select: {
        contentType: true,
        data: false,
        small: true,
        user: { select: { id: true } },
        event: { select: { status: true } },
      },
    });
  });

  it('the poster of an event the superadmin hid is not served any more (QA-A381)', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.uploadedImage.findUnique.mockResolvedValue({
      contentType: 'image/webp',
      data: Uint8Array.from([1]),
      user: null,
      event: { status: 'hidden' },
    } as never);

    await expect(
      new ImageRepository(prisma).findImage('k1'),
    ).resolves.toBeNull();
  });

  it("tells a user's profile photo from an event's or a group's image (#64)", async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.uploadedImage.findUnique.mockResolvedValue({
      contentType: 'image/webp',
      data: Uint8Array.from([5]),
      user: { id: 'u1' },
    } as never);

    await expect(
      new ImageRepository(prisma).findImage('photo'),
    ).resolves.toMatchObject({ profilePhoto: true });
  });

  it('copies an image to a new key with the same bytes (#64)', async () => {
    const prisma = mockDeep<PrismaService>();
    const stored = {
      contentType: 'image/webp',
      data: Uint8Array.from([1, 2]),
      size: 2,
      small: Uint8Array.from([3]),
    };
    prisma.uploadedImage.findUnique.mockResolvedValue(stored as never);
    prisma.uploadedImage.create.mockResolvedValue({ key: 'k2' } as never);

    await expect(copyImage(prisma, 'k1')).resolves.toBe('k2');
    expect(prisma.uploadedImage.create).toHaveBeenCalledWith({
      data: stored,
      select: { key: true },
    });
  });

  it('copying an unknown key creates nothing', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.uploadedImage.findUnique.mockResolvedValue(null);

    await expect(copyImage(prisma, 'nope')).resolves.toBeNull();
    expect(prisma.uploadedImage.create).not.toHaveBeenCalled();
  });

  it('an unknown key is null', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.uploadedImage.findUnique.mockResolvedValue(null);

    await expect(
      new ImageRepository(prisma).findImage('nope'),
    ).resolves.toBeNull();
  });
});
