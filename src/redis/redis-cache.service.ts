import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisCacheService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisCacheService.name);
  private readonly client: Redis;

  constructor(config: ConfigService) {
    this.client = new Redis(config.getOrThrow<string>('REDIS_URL'));
    this.client.on('error', (error: Error) => {
      this.logger.error(`Conexão Redis: ${error.message}`);
    });
  }

  async get<T>(key: string): Promise<T | null> {
    let value: string | null;

    try {
      value = await this.client.get(key);
    } catch (error) {
      this.logger.warn(
        `Cache Redis indisponível ao ler "${key}": ${this.errorMessage(error)}`,
      );
      return null;
    }

    if (value === null) {
      return null;
    }

    try {
      return JSON.parse(value) as T;
    } catch (error) {
      throw new Error(`Valor inválido no cache Redis para a chave "${key}"`, {
        cause: error,
      });
    }
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    const serialized = JSON.stringify(value);

    if (serialized === undefined) {
      throw new TypeError(`O valor do cache "${key}" não pode ser serializado`);
    }

    try {
      await this.client.set(key, serialized, 'EX', ttlSeconds);
    } catch (error) {
      this.logger.warn(
        `Cache Redis indisponível ao gravar "${key}": ${this.errorMessage(error)}`,
      );
    }
  }

  async delete(...keys: string[]): Promise<void> {
    if (keys.length > 0) {
      try {
        await this.client.del(...keys);
      } catch (error) {
        this.logger.error(
          `Não foi possível invalidar o cache Redis (${keys.join(', ')}): ${this.errorMessage(error)}`,
        );
      }
    }
  }

  ping(): Promise<string> {
    return this.client.ping();
  }

  onModuleDestroy(): void {
    this.client.disconnect();
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
