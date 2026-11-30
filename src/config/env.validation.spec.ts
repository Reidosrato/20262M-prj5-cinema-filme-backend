import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  it('usa Redis local por padrão', () => {
    const config = validateEnv({
      DATABASE_URL: 'mysql://user:password@localhost:3306/cinema',
    });

    expect(config.REDIS_URL).toBe('redis://localhost:6379');
  });

  it('rejeita uma URL Redis inválida', () => {
    expect(() =>
      validateEnv({
        DATABASE_URL: 'mysql://user:password@localhost:3306/cinema',
        REDIS_URL: 'http://localhost:6379',
      }),
    ).toThrow('REDIS_URL deve começar com redis:// ou rediss://');
  });
});
