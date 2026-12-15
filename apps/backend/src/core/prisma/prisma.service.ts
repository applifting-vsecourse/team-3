import { BackgroundWork } from '@/core/shutdown/background-work';
import { PrismaClient } from '@/generated/prisma/client';
import {
  Injectable,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';

// Prisma 7 connects through a driver adapter rather than a `url` in the schema,
// so the connection string is read here. CLI commands (migrate, studio) read it
// from prisma.config.ts instead.
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnApplicationShutdown
{
  constructor(private readonly background: BackgroundWork) {
    super({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  // After the HTTP server has closed, so no request is left to start more work.
  async onApplicationShutdown(): Promise<void> {
    await this.background.drain();
    await this.$disconnect();
  }
}
