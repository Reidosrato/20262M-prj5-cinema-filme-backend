import { describe, expect, it } from '@jest/globals';
import { FilmesService } from './filmes.service';

describe('FilmesService cache', () => {
  it('serve a listagem do cache enquanto a chave estiver válida', async () => {
    const filme = { idFilme: 1, titulo: 'Filme de teste' };
    let cached: unknown = null;
    let databaseReads = 0;
    const prisma = {
      filme: {
        findMany: async () => {
          databaseReads += 1;
          return [filme];
        },
      },
    };
    const cache = {
      get: async <T>() => cached as T | null,
      set: async <T>(_key: string, value: T) => {
        cached = value;
      },
      delete: async () => undefined,
    };
    const service = new FilmesService(prisma as never, cache as never);

    await expect(service.findAll()).resolves.toEqual([filme]);
    await expect(service.findAll()).resolves.toEqual([filme]);
    expect(databaseReads).toBe(1);
  });

  it('invalida a listagem e o detalhe após atualizar um filme', async () => {
    const deletions: string[][] = [];
    const filme = { idFilme: 7, titulo: 'Filme antigo' };
    const prisma = {
      filme: {
        update: async () => ({ ...filme, titulo: 'Filme novo' }),
      },
    };
    const cache = {
      get: async <T>() => filme as T,
      set: async () => undefined,
      delete: async (...keys: string[]) => {
        deletions.push(keys);
      },
    };
    const service = new FilmesService(prisma as never, cache as never);

    await service.update(7, { titulo: 'Filme novo' });

    expect(deletions).toEqual([
      ['catalogo:filmes:list', 'catalogo:filmes:7'],
    ]);
  });
});
