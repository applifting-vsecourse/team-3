import { readFile } from 'node:fs/promises';
import type { EventDetail } from '@/modules/event/domain/event';
import type { EventRepository } from '@/modules/event/repositories/event.repository';
import type { ImageRepository } from '@/modules/image/repositories/image.repository';
import type { NotificationService } from '@/modules/notification/services/notification.service';
import type { Made } from '@/shared/cache/bytes-cache';
import { Logger, NotFoundException } from '@nestjs/common';
import { mock, type MockProxy } from 'jest-mock-extended';
import sharp from 'sharp';
import { EventPreviewCardService } from './event-preview-card.service';
import { EventsService } from './events.service';

// as deployed: no frontend beside the backend, the photos come over HTTP
jest.mock('node:fs/promises', () => ({ readFile: jest.fn() }));

const ID = 'cmi4q2x7k0001s60h8d2b3f9z';
const OTHER_ID = 'cmi4q2x7k0002s60h8d2b3f9z';
const FRONTEND = 'https://hobbyhub.test';
const now = new Date('2026-12-01T10:00:00.000Z');

const detail = (overrides: Partial<EventDetail> = {}): EventDetail =>
  ({
    id: ID,
    title: 'Večerní florbal',
    activity: { id: 'a1', slug: 'florbal', name: 'Florbal' },
    startsAt: new Date('2026-12-05T16:00:00.000Z'),
    endsAt: null,
    address: 'Hala, Praha 9',
    locality: { id: 'l1', slug: 'praha-9', name: 'Praha 9' },
    capacity: {
      approvedCount: 3,
      offAppCount: 0,
      missingToMin: 1,
      freeSpots: 5,
      isFull: false,
    },
    maxParticipants: 8,
    imageKey: null,
    visibility: 'public',
    status: 'published',
    ...overrides,
  }) as EventDetail;

const picture = (background: string): Promise<Buffer> =>
  sharp({ create: { width: 96, height: 64, channels: 3, background } })
    .webp()
    .toBuffer();

const answer = (body: Buffer | string, type: string, status = 200): Response =>
  new Response(typeof body === 'string' ? body : new Uint8Array(body), {
    status,
    headers: { 'content-type': type },
  });

describe('the picture of a link preview, kept on the server', () => {
  let photo: Buffer;
  let fetched: jest.SpiedFunction<typeof fetch>;
  let warned: jest.SpyInstance;
  let drawn: jest.SpyInstance;

  beforeAll(async () => {
    photo = await picture('#884422');
  });

  beforeEach(() => {
    jest.mocked(readFile).mockRejectedValue(new Error('ENOENT'));
    fetched = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => answer(photo, 'image/webp'));
    warned = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    drawn = jest.spyOn(sharp.prototype, 'composite');
  });
  afterEach(() => jest.restoreAllMocks());

  const setup = (
    event: EventDetail | null = detail(),
  ): {
    events: MockProxy<EventRepository>;
    images: MockProxy<ImageRepository>;
    get: (id?: string, at?: Date) => Promise<Made>;
  } => {
    const events = mock<EventRepository>();
    events.findEventDetail.mockResolvedValue(event);
    const images = mock<ImageRepository>();
    const service = new EventsService(
      events,
      mock<NotificationService>(),
      new EventPreviewCardService(images),
    );
    return {
      events,
      images,
      get: (id = ID, at = now): Promise<Made> =>
        service.getLinkPreviewImage(id, FRONTEND, at),
    };
  };

  it('draws a 1200 × 630 JPEG once and reads the event on every request', async () => {
    const { events, get } = setup();

    const first = await get();
    const second = await get();

    await expect(sharp(first.bytes).metadata()).resolves.toMatchObject({
      format: 'jpeg',
      width: 1200,
      height: 630,
    });
    expect(second.bytes).toBe(first.bytes);
    expect(drawn).toHaveBeenCalledTimes(1);
    expect(fetched).toHaveBeenCalledTimes(1);
    // before and after drawing, then once for the kept one
    expect(events.findEventDetail).toHaveBeenCalledTimes(3);
  });

  it.each<[string, EventDetail | null]>([
    ['link-only', detail({ visibility: 'private' })],
    ['members-only', detail({ visibility: 'members' })],
    ['hidden', detail({ status: 'hidden' })],
    ['deleted', null],
  ])('404 once the event is %s, a kept picture or not', async (_, after) => {
    const { events, get } = setup();
    await get();
    events.findEventDetail.mockResolvedValue(after);

    await expect(get()).rejects.toBeInstanceOf(NotFoundException);

    events.findEventDetail.mockResolvedValue(detail());
    await expect(get()).resolves.toMatchObject({ keep: true });
    expect(drawn).toHaveBeenCalledTimes(1);
  });

  it('404 when the event stops being public while its picture is drawn', async () => {
    const { events, get } = setup();
    events.findEventDetail
      .mockResolvedValueOnce(detail())
      .mockResolvedValueOnce(detail({ visibility: 'private' }));

    await expect(get()).rejects.toBeInstanceOf(NotFoundException);
    expect(drawn).toHaveBeenCalledTimes(1);
  });

  it.each<[string, Partial<EventDetail>, Date]>([
    ['a new title', { title: 'Ranní florbal' }, now],
    ['a new start', { startsAt: new Date('2026-12-06T16:00:00.000Z') }, now],
    [
      'one more person',
      { capacity: { ...detail().capacity, approvedCount: 4, missingToMin: 0 } },
      now,
    ],
    ['a cancelled event', { status: 'cancelled' }, now],
    ['an event that is over', {}, new Date('2026-12-07T10:00:00.000Z')],
  ])('%s gets a new picture', async (_, change, at) => {
    const { events, get } = setup();
    const before = await get();
    events.findEventDetail.mockResolvedValue(detail(change));

    const after = await get(ID, at);

    expect(after.bytes.equals(before.bytes)).toBe(false);
    expect(drawn).toHaveBeenCalledTimes(2);
    // the activity's photo is the same one
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it('a new upload gets a new picture, without the activity’s photo', async () => {
    const { events, images, get } = setup(detail({ imageKey: 'k1' }));
    images.findImage.mockImplementation(async (key) => ({
      contentType: 'image/webp',
      data: await picture(key === 'k1' ? '#ff0000' : '#0000ff'),
      profilePhoto: false,
    }));

    const before = await get();
    await get();
    expect(images.findImage).toHaveBeenCalledTimes(1);
    events.findEventDetail.mockResolvedValue(detail({ imageKey: 'k2' }));
    const after = await get();

    expect(after.bytes.equals(before.bytes)).toBe(false);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('two events of one activity at once share its photo, not the picture', async () => {
    const { events, get } = setup();
    events.findEventDetail.mockImplementation(async (id) =>
      detail({ id, title: id === ID ? 'První' : 'Druhá' }),
    );

    const [first, again, other] = await Promise.all([
      get(ID),
      get(ID),
      get(OTHER_ID),
    ]);

    expect(again.bytes).toBe(first.bytes);
    expect(other.bytes.equals(first.bytes)).toBe(false);
    expect(drawn).toHaveBeenCalledTimes(2);
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it('an event changed while its picture is drawn: each request gets its own state', async () => {
    const { events, get } = setup();
    let send!: (response: Response) => void;
    fetched.mockImplementationOnce(
      () => new Promise<Response>((resolve) => (send = resolve)),
    );
    events.findEventDetail
      .mockResolvedValueOnce(detail())
      .mockResolvedValueOnce(detail({ title: 'Ranní florbal' }));

    const before = get();
    const after = get();
    await new Promise((resolve) => setImmediate(resolve));
    send(answer(photo, 'image/webp'));
    const [old, fresh] = await Promise.all([before, after]);
    expect(old.bytes.equals(fresh.bytes)).toBe(false);

    events.findEventDetail.mockResolvedValue(
      detail({ title: 'Ranní florbal' }),
    );
    expect((await get()).bytes).toBe(fresh.bytes);
  });

  it.each<[string, () => Promise<Response>]>([
    ['is down', (): Promise<Response> => Promise.reject(new Error('timeout'))],
    [
      'answers 502',
      (): Promise<Response> => Promise.resolve(answer('', 'text/html', 502)),
    ],
    [
      'sends an empty photo',
      (): Promise<Response> => Promise.resolve(answer('', 'image/webp')),
    ],
    [
      'answers with the app’s page',
      (): Promise<Response> =>
        Promise.resolve(answer('<!doctype html>', 'text/html')),
    ],
  ])(
    'the frontend %s: the plain band for now, the photo on the next request',
    async (_, failing) => {
      const { get } = setup();
      fetched.mockImplementationOnce(failing);

      const makeshift = await get();
      expect(makeshift.keep).toBe(false);
      expect(warned).toHaveBeenCalledTimes(1);

      const proper = await get();
      expect(proper.keep).toBe(true);
      expect(proper.bytes.equals(makeshift.bytes)).toBe(false);
      expect((await get()).bytes).toBe(proper.bytes);
      expect(fetched).toHaveBeenCalledTimes(2);
    },
  );

  it('reads an empty activity file again on the next request', async () => {
    const { get } = setup();
    const read = jest.mocked(readFile).mockClear();
    read
      .mockResolvedValueOnce(Buffer.alloc(0))
      .mockResolvedValueOnce(Buffer.from(photo));

    const makeshift = await get();
    expect(makeshift.keep).toBe(false);

    const proper = await get();
    expect(proper.keep).toBe(true);
    expect(proper.bytes.equals(makeshift.bytes)).toBe(false);
    expect((await get()).bytes).toBe(proper.bytes);
    expect(read).toHaveBeenCalledTimes(2);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('a damaged photo fails one request and is fetched again on the next', async () => {
    const { get } = setup();
    fetched.mockImplementationOnce(async () =>
      answer('not a picture', 'image/webp'),
    );

    await expect(get()).rejects.toThrow();
    await expect(get()).resolves.toMatchObject({ keep: true });
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it('a damaged upload fails its own card and leaves the activity’s photo kept', async () => {
    const { events, images, get } = setup();
    images.findImage.mockResolvedValue({
      contentType: 'image/webp',
      data: Buffer.from('not a picture'),
      profilePhoto: false,
    });
    await get();

    events.findEventDetail.mockResolvedValue(detail({ imageKey: 'k1' }));
    await expect(get(OTHER_ID)).rejects.toThrow();

    events.findEventDetail.mockResolvedValue(detail({ title: 'Další' }));
    await expect(get()).resolves.toMatchObject({ keep: true });
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it('an upload that is gone: the activity’s photo for now', async () => {
    const { images, get } = setup(detail({ imageKey: 'k1' }));
    images.findImage.mockResolvedValue(null);

    await expect(get()).resolves.toMatchObject({ keep: false });
    await get();

    expect(images.findImage).toHaveBeenCalledTimes(2);
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it('an activity without a photo: the plain band is its picture', async () => {
    const { get } = setup(
      detail({
        activity: { ...detail().activity, slug: 'nova-aktivita' },
      }),
    );

    await expect(get()).resolves.toMatchObject({ keep: true });
    await get();

    expect(drawn).toHaveBeenCalledTimes(1);
    expect(fetched).not.toHaveBeenCalled();
  });
});
