import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import { ImageRepository } from './image.repository';

describe('ImageRepository (#77)', () => {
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

  it('an unknown key is null', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.uploadedImage.findUnique.mockResolvedValue(null);

    await expect(
      new ImageRepository(prisma).findImage('nope'),
    ).resolves.toBeNull();
  });
});
