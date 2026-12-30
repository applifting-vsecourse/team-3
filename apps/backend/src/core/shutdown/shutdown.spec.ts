import { PrismaService } from '@/core/prisma/prisma.service';
import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BackgroundWork } from './background-work';

@Controller('ping')
class PingController {
  constructor(private readonly background: BackgroundWork) {}

  @Get()
  ping(): string {
    this.background.run(async () => {
      order.push('work of the last request');
    });
    return 'pong';
  }
}

let order: string[] = [];

const start = async (): Promise<{
  app: INestApplication;
  background: BackgroundWork;
  url: string;
}> => {
  const moduleRef = await Test.createTestingModule({
    controllers: [PingController],
    providers: [BackgroundWork, PrismaService],
  }).compile();
  const prisma = moduleRef.get(PrismaService);
  jest.spyOn(prisma, '$connect').mockResolvedValue();
  jest.spyOn(prisma, '$disconnect').mockImplementation(async () => {
    order.push('database closed');
  });
  const app = moduleRef.createNestApplication();
  await app.listen(0, '127.0.0.1');
  return {
    app,
    background: moduleRef.get(BackgroundWork),
    url: `${await app.getUrl()}/ping`,
  };
};

// the hooks as Nest calls them on SIGTERM, on a server that really listens
describe('shutdown', () => {
  beforeEach(() => {
    order = [];
  });

  it('answers while an e-mail is on its way, closes the database last', async () => {
    const { app, background, url } = await start();
    let finish = (): void => undefined;
    background.run(async () => {
      await new Promise<void>((resolve) => (finish = resolve));
      order.push('e-mail sent');
    });

    const closed = app.close();
    // the shutdown is waiting for the e-mail by now
    await new Promise((resolve) => setTimeout(resolve, 50));
    const answer = await fetch(url, { headers: { connection: 'close' } });
    expect(answer.status).toBe(200);
    expect(order).not.toContain('database closed');
    finish();
    await closed;
    expect(order).toEqual([
      'work of the last request',
      'e-mail sent',
      'database closed',
    ]);
    await expect(fetch(url)).rejects.toThrow();
    // starting a server takes seconds on a busy machine
  }, 30_000);
});
