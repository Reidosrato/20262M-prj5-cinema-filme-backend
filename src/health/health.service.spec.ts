import { describe, expect, it } from '@jest/globals';
import { ServiceUnavailableException } from '@nestjs/common';
import { HealthService } from './health.service';

describe('HealthService', () => {
  it('retorna status ok quando o banco responde', async () => {
    const prisma = {
      $queryRaw: async () => [{ 1: 1 }],
    };
    const cache = { ping: async () => 'PONG' };

    const service = new HealthService(prisma as never, cache as never);

    await expect(service.check()).resolves.toEqual({
      status: 'ok',
      database: 'up',
      redis: 'up',
    });
  });

  it('lança indisponibilidade quando o banco falha', async () => {
    const prisma = {
      $queryRaw: async () => {
        throw new Error('database offline');
      },
    };
    const cache = { ping: async () => 'PONG' };

    const service = new HealthService(prisma as never, cache as never);

    await expect(service.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('retorna indisponibilidade quando o Redis falha', async () => {
    const prisma = { $queryRaw: async () => [{ 1: 1 }] };
    const cache = {
      ping: async () => {
        throw new Error('redis offline');
      },
    };

    const service = new HealthService(prisma as never, cache as never);

    await expect(service.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
