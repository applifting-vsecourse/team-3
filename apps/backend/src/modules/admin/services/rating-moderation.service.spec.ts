import { RatingModerationRepository } from '@/modules/admin/repositories/rating-moderation.repository';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { mock } from 'jest-mock-extended';
import { RatingModerationService } from './rating-moderation.service';

const now = new Date('2026-12-06T10:00:00.000Z');

describe('RatingModerationService (#71)', () => {
  const setup = (): {
    repository: ReturnType<typeof mock<RatingModerationRepository>>;
    service: RatingModerationService;
  } => {
    const repository = mock<RatingModerationRepository>();
    return { repository, service: new RatingModerationService(repository) };
  };

  it('deletes with the trimmed reason', async () => {
    const { repository, service } = setup();
    repository.deleteRating.mockResolvedValue('deleted');

    await service.deleteRating('rating', 'r1', 'admin1', '  Urážky ', now);

    expect(repository.deleteRating).toHaveBeenCalledWith(
      'rating',
      'r1',
      'admin1',
      'Urážky',
      now,
    );
  });

  it('a blank reason never reaches the repository', async () => {
    const { repository, service } = setup();

    await expect(
      service.deleteRating('rating', 'r1', 'admin1', '  ', now),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.deleteRating).not.toHaveBeenCalled();
  });

  it('a missing rating is 404, a deleted one 409 RATING_ALREADY_DELETED', async () => {
    const { repository, service } = setup();
    repository.deleteRating.mockResolvedValueOnce(null);
    await expect(
      service.deleteRating('rating', 'r1', 'admin1', 'x', now),
    ).rejects.toBeInstanceOf(NotFoundException);

    repository.deleteRating.mockResolvedValueOnce('already-deleted');
    await expect(
      service.deleteRating('rating', 'r1', 'admin1', 'x', now),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
