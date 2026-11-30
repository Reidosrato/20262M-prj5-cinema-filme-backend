import { Injectable, NotFoundException } from '@nestjs/common';
import type { Filme } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisCacheService } from '../redis/redis-cache.service';
import { CreateFilmeDto } from './dto/create-filme.dto';
import { UpdateFilmeDto } from './dto/update-filme.dto';

const FILMES_CACHE_KEY = 'catalogo:filmes';
const FILME_CACHE_TTL_SECONDS = 60;

@Injectable()
export class FilmesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: RedisCacheService,
  ) {}

  async create(dto: CreateFilmeDto) {
    const filme = await this.prisma.filme.create({ data: dto });
    await this.cache.delete(`${FILMES_CACHE_KEY}:list`);
    return filme;
  }

  async findAll() {
    const cacheKey = `${FILMES_CACHE_KEY}:list`;
    const cached = await this.cache.get<Filme[]>(cacheKey);

    if (cached !== null) {
      return cached;
    }

    const filmes = await this.prisma.filme.findMany({
      orderBy: { idFilme: 'asc' },
    });

    await this.cache.set(cacheKey, filmes, FILME_CACHE_TTL_SECONDS);
    return filmes;
  }

  async findOne(id: number) {
    const cacheKey = `${FILMES_CACHE_KEY}:${id}`;
    const cached = await this.cache.get<Filme>(cacheKey);

    if (cached !== null) {
      return cached;
    }

    const filme = await this.prisma.filme.findUnique({
      where: { idFilme: id },
    });

    if (!filme) {
      throw new NotFoundException(`Filme ${id} não encontrado`);
    }

    await this.cache.set(cacheKey, filme, FILME_CACHE_TTL_SECONDS);
    return filme;
  }

  async update(id: number, dto: UpdateFilmeDto) {
    await this.findOne(id);

    const filme = await this.prisma.filme.update({
      where: { idFilme: id },
      data: dto,
    });

    await this.invalidateCache(id);
    return filme;
  }

  async remove(id: number) {
    await this.findOne(id);

    const filme = await this.prisma.filme.delete({
      where: { idFilme: id },
    });

    await this.invalidateCache(id);
    return filme;
  }

  private invalidateCache(id: number) {
    return this.cache.delete(`${FILMES_CACHE_KEY}:list`, `${FILMES_CACHE_KEY}:${id}`);
  }
}
