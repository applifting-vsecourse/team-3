import { ImageRepository } from '@/modules/image/repositories/image.repository';
import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import {
  ApiOperation,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';

/**
 * The uploaded images of events and groups (#77) and profile photos (#64).
 * An `imageKey` is a random UUID, a new one for every upload. Event and group
 * images are public as the cards that show them; a profile photo is seen only
 * by whom `photoVisibility` lets, gets a new key when that narrows, and is
 * never kept by a shared cache, so an old copy doesn't outlive the change.
 */
@ApiTags('images')
@Controller('images')
export class ImagesController {
  constructor(private readonly images: ImageRepository) {}

  @Get(':key/small')
  @ApiOperation({
    summary:
      'The small variant of an image (WebP, at most 480 px wide), for the cards',
  })
  @ApiProduces('image/webp', 'image/jpeg', 'image/png')
  @ApiResponse({ status: 200, description: 'The image' })
  @ApiResponse({ status: 404, description: 'No such image' })
  async small(
    @Param('key') key: string,
    @Res() response: Response,
  ): Promise<void> {
    await this.send(key, 'small', response);
  }

  @Get(':key')
  @ApiOperation({
    summary:
      "An event's or a group's own image by its `imageKey` (#77), or a profile photo (#64)",
    description:
      'WebP, at most 1600 px wide. Cached for a day, so an image taken down (a hidden event) goes from caches too (QA-A381). A profile photo is never cached (`private, no-store`). 404 for the poster of a hidden event.',
  })
  @ApiProduces('image/webp', 'image/jpeg', 'image/png')
  @ApiResponse({ status: 200, description: 'The image' })
  @ApiResponse({ status: 404, description: 'No such image' })
  async image(
    @Param('key') key: string,
    @Res() response: Response,
  ): Promise<void> {
    await this.send(key, 'full', response);
  }

  private async send(
    key: string,
    size: 'full' | 'small',
    response: Response,
  ): Promise<void> {
    const image = await this.images.findImage(key, size);
    if (!image)
      throw new NotFoundException({
        code: 'IMAGE_NOT_FOUND',
        message: 'Obrázek neexistuje.',
      });
    response
      .status(200)
      .set({
        // checked by its content on upload; never sniffed as anything else
        'Content-Type': image.contentType,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cache-Control': image.profilePhoto
          ? 'private, no-store'
          : // a day, not a year: an image taken down (a hidden event, QA-A381) doesn't stay in
            // shared caches and browsers for a year
            'public, max-age=86400',
        // helmet's same-origin would block the <img> wherever the app and the
        // API are two origins of one site (localhost:3050 and :4050)
        'Cross-Origin-Resource-Policy': 'same-site',
      })
      .send(Buffer.from(image.data));
  }
}
