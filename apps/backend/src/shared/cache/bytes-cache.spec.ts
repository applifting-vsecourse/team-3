import { BytesCache, type Made } from './bytes-cache';

const made = (length: number, keep = true): Made => ({
  bytes: Buffer.alloc(length),
  keep,
});

const setup = (
  limits: Partial<ConstructorParameters<typeof BytesCache>[0]> = {},
): BytesCache =>
  new BytesCache({ maxEntries: 3, maxBytes: 100, ttlMs: 1000, ...limits });

describe('BytesCache', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('makes a key once, until it expires', async () => {
    const cache = setup();
    const make = jest.fn(async () => made(10));

    const first = await cache.getOrMake('a', make);
    jest.advanceTimersByTime(999);
    expect((await cache.getOrMake('a', make)).bytes).toBe(first.bytes);
    expect(make).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(1);
    await cache.getOrMake('a', make);
    expect(make).toHaveBeenCalledTimes(2);
    expect(cache.size).toEqual({ entries: 1, bytes: 10 });
  });

  it('over the number of entries drops the least recently used', async () => {
    const cache = setup();
    const make = jest.fn(async () => made(10));
    for (const key of ['a', 'b', 'c', 'a', 'd']) {
      await cache.getOrMake(key, make);
    }
    expect(cache.size).toEqual({ entries: 3, bytes: 30 });

    make.mockClear();
    await cache.getOrMake('a', make);
    expect(make).not.toHaveBeenCalled();
    await cache.getOrMake('b', make);
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('over the bytes drops as many as it takes', async () => {
    const cache = setup();
    await cache.getOrMake('a', async () => made(40));
    await cache.getOrMake('b', async () => made(40));
    await cache.getOrMake('c', async () => made(90));
    expect(cache.size).toEqual({ entries: 1, bytes: 90 });
  });

  it('gives out one bigger than the whole cache and keeps the others', async () => {
    const cache = setup();
    await cache.getOrMake('a', async () => made(40));
    const big = await cache.getOrMake('b', async () => made(101));
    expect(big.bytes).toHaveLength(101);
    expect(cache.size).toEqual({ entries: 1, bytes: 40 });
  });

  it('a new entry clears the expired ones out', async () => {
    const cache = setup();
    await cache.getOrMake('a', async () => made(10));
    await cache.getOrMake('b', async () => made(10));
    jest.advanceTimersByTime(1000);
    await cache.getOrMake('c', async () => made(10));
    expect(cache.size).toEqual({ entries: 1, bytes: 10 });
  });

  it('requests at once share one making, other keys do not wait for it', async () => {
    const cache = setup();
    let finish!: (value: Made) => void;
    const slow = jest.fn(
      () => new Promise<Made>((resolve) => (finish = resolve)),
    );

    const both = Promise.all([
      cache.getOrMake('a', slow),
      cache.getOrMake('a', slow),
    ]);
    await expect(
      cache.getOrMake('b', async () => made(1)),
    ).resolves.toMatchObject({ keep: true });
    finish(made(10));

    const [first, second] = await both;
    expect(first.bytes).toBe(second.bytes);
    expect(slow).toHaveBeenCalledTimes(1);
  });

  it('a failure reaches everyone who waited and the next request tries again', async () => {
    const cache = setup();
    const make = jest
      .fn<Promise<Made>, []>()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValue(made(10));

    const results = await Promise.allSettled([
      cache.getOrMake('a', make),
      cache.getOrMake('a', make),
    ]);
    expect(results.map((result) => result.status)).toEqual([
      'rejected',
      'rejected',
    ]);
    expect(make).toHaveBeenCalledTimes(1);
    await expect(cache.getOrMake('a', make)).resolves.toMatchObject({
      keep: true,
    });
  });

  it('does not keep a makeshift one', async () => {
    const cache = setup();
    const make = jest.fn(async () => made(10, false));
    await cache.getOrMake('a', make);
    await cache.getOrMake('a', make);
    expect(make).toHaveBeenCalledTimes(2);
    expect(cache.size).toEqual({ entries: 0, bytes: 0 });
  });
});
