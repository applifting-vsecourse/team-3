import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  RemoveFriendshipQueryDto,
  RequestFriendshipQueryDto,
  UpdateFriendshipDto,
} from './friendship.dto';

const invalidOf = (body: Record<string, unknown>): string[] =>
  validateSync(plainToInstance(UpdateFriendshipDto, body), {
    whitelist: true,
    forbidNonWhitelisted: true,
  }).map((error) => error.property);

describe('UpdateFriendshipDto (#307)', () => {
  it('takes a rejection', () => {
    expect(invalidOf({ status: 'rejected' })).toEqual([]);
  });

  // accepting is POST (Přidat do přátel), removing is DELETE
  it.each([{}, { status: 'accepted' }, { status: 'pending' }])(
    'refuses %o',
    (body) => {
      expect(invalidOf(body)).toEqual(['status']);
    },
  );

  it('refuses anything else in the body', () => {
    expect(invalidOf({ status: 'rejected', requesterId: 'x' })).toEqual([
      'requesterId',
    ]);
  });
});

describe('the intent in the query (QA-A108, QA-A109)', () => {
  const invalid = (
    dto: new () => object,
    query: Record<string, unknown>,
  ): string[] =>
    validateSync(plainToInstance(dto, query) as object, {
      whitelist: true,
      forbidNonWhitelisted: true,
    }).map((error) => error.property);

  it('is optional, and only what each action can mean', () => {
    expect(invalid(RequestFriendshipQueryDto, {})).toEqual([]);
    expect(invalid(RequestFriendshipQueryDto, { intent: 'accept' })).toEqual(
      [],
    );
    expect(invalid(RequestFriendshipQueryDto, { intent: 'cancel' })).toEqual([
      'intent',
    ]);
    expect(invalid(RemoveFriendshipQueryDto, {})).toEqual([]);
    expect(invalid(RemoveFriendshipQueryDto, { intent: 'cancel' })).toEqual([]);
    expect(invalid(RemoveFriendshipQueryDto, { intent: 'unfriend' })).toEqual(
      [],
    );
    expect(invalid(RemoveFriendshipQueryDto, { intent: 'accept' })).toEqual([
      'intent',
    ]);
  });
});
