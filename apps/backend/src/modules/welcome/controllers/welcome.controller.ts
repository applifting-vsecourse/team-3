import { apiDocsEnabled } from '@/core/api-docs/api-docs-enabled';
import { PrismaService } from '@/core/prisma/prisma.service';
import { Config } from '@/shared/config/config.service';
import {
  Controller,
  Get,
  ServiceUnavailableException,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
} from '@nestjs/swagger';
import { WelcomeDto } from './dto/welcome.dto';

@Controller()
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class WelcomeController {
  constructor(
    private readonly config: Config,
    private readonly prisma: PrismaService,
  ) {}

  @Get('/')
  @ApiOperation({
    summary: 'Welcome message',
    description:
      'Welcome message including name, description, version and useful links',
  })
  async getWelcomeMessage(): Promise<WelcomeDto> {
    return {
      message: `Welcome to ${this.config.name}`,
      name: this.config.name,
      description: this.config.description,
      version: this.config.version,
      healthCheck: '/api/health',
      restApi: '/api',
      // only where they are on (API_DOCS, N-9)
      ...(apiDocsEnabled(this.config) && {
        swaggerDocs: '/api/docs',
        authEndpointsDocs: '/api/auth/reference',
      }),
    };
  }

  @Get('/health')
  @ApiOperation({ summary: 'Check API and database availability' })
  @ApiOkResponse({ description: 'The API and database are available' })
  @ApiServiceUnavailableResponse({ description: 'The database is unavailable' })
  async getHealth(): Promise<{ status: 'ok'; database: 'up' }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({
        status: 'unavailable',
        database: 'down',
      });
    }
    return { status: 'ok', database: 'up' };
  }
}
