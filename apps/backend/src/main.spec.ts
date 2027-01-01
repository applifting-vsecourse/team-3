import { NestFactory } from '@nestjs/core';

jest.mock('./app.module', () => ({ AppModule: class {} }));
jest.mock('./core/configure-app', () => ({ configureApp: jest.fn() }));
jest.mock('./core/api-docs/api-docs', () => ({ setupApiDocs: jest.fn() }));

// without the hooks a deploy ends the process at once and drops what it was sending
it('listens for SIGTERM before it takes requests', async () => {
  const calls: string[] = [];
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  const listening = new Promise<void>((resolve) => {
    jest.spyOn(NestFactory, 'create').mockResolvedValue({
      get: () => ({ nodeEnv: 'production', port: 0 }),
      enableShutdownHooks: () => calls.push('hooks'),
      listen: async () => {
        calls.push('listen');
        resolve();
      },
    } as never);
  });

  await import('./main');
  await listening;

  expect(calls).toEqual(['hooks', 'listen']);
});
