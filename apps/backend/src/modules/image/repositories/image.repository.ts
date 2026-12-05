import { PrismaService } from '@/core/prisma/prisma.service';
import { StoredImage } from '@/shared/image/uploaded-image';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ImageRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * An uploaded image by its key, or its small variant for the cards; null
   * when there is none. `profilePhoto`: it is someone's profile photo (#64),
   * which only some may see, so no shared cache may keep it.
   */
  async findImage(
    key: string,
    size: 'full' | 'small' = 'full',
  ): Promise<StoredImage | null> {
    const image = await this.prisma.uploadedImage.findUnique({
      where: { key },
      select: {
        contentType: true,
        data: size === 'full',
        small: size === 'small',
        user: { select: { id: true } },
      },
    });
    if (!image) return null;
    const data = size === 'small' ? image.small : image.data;
    return data
      ? { contentType: image.contentType, data, profilePhoto: !!image.user }
      : null;
  }
}
