import { Injectable, NotFoundException } from '@nestjs/common';
import type { Sala as PrismaSala, TipoSala as PrismaTipoSala } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisCacheService } from '../redis/redis-cache.service';
import { CreateSalaDto } from './dto/create-sala.dto';
import {
  fromPrismaTipoSala,
  TipoSala,
  toPrismaTipoSala,
} from './dto/tipo-sala.enum';
import { UpdateSalaDto } from './dto/update-sala.dto';

const SALAS_CACHE_KEY = 'catalogo:salas';
const SALA_CACHE_TTL_SECONDS = 60;

@Injectable()
export class SalasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: RedisCacheService,
  ) {}

  async create(dto: CreateSalaDto) {
    const sala = await this.prisma.sala.create({
      data: { ...dto, tipoSala: toPrismaTipoSala(dto.tipoSala) },
    });

    await this.cache.delete(`${SALAS_CACHE_KEY}:list`);
    return this.toResponse(sala);
  }

  async findAll() {
    const cacheKey = `${SALAS_CACHE_KEY}:list`;
    const cached = await this.cache.get<PrismaSala[]>(cacheKey);

    if (cached !== null) {
      return cached.map((sala) => this.toResponse(sala));
    }

    const salas = await this.prisma.sala.findMany({
      orderBy: { idSala: 'asc' },
    });

    await this.cache.set(cacheKey, salas, SALA_CACHE_TTL_SECONDS);
    return salas.map((sala) => this.toResponse(sala));
  }

  async findOne(id: number) {
    const cacheKey = `${SALAS_CACHE_KEY}:${id}`;
    const cached = await this.cache.get<PrismaSala>(cacheKey);

    if (cached !== null) {
      return this.toResponse(cached);
    }

    const sala = await this.prisma.sala.findUnique({
      where: { idSala: id },
    });

    if (!sala) {
      throw new NotFoundException(`Sala ${id} não encontrada`);
    }

    await this.cache.set(cacheKey, sala, SALA_CACHE_TTL_SECONDS);
    return this.toResponse(sala);
  }

  async update(id: number, dto: UpdateSalaDto) {
    await this.findOne(id);
    const { tipoSala, ...data } = dto;

    const sala = await this.prisma.sala.update({
      where: { idSala: id },
      data: {
        ...data,
        ...(tipoSala !== undefined && {
          tipoSala: toPrismaTipoSala(tipoSala),
        }),
      },
    });

    await this.invalidateCache(id);
    return this.toResponse(sala);
  }

  async remove(id: number) {
    await this.findOne(id);

    const sala = await this.prisma.sala.delete({
      where: { idSala: id },
    });

    await this.invalidateCache(id);
    return this.toResponse(sala);
  }

  private invalidateCache(id: number) {
    return this.cache.delete(`${SALAS_CACHE_KEY}:list`, `${SALAS_CACHE_KEY}:${id}`);
  }

  private toResponse<T extends { tipoSala: PrismaTipoSala }>(
    sala: T,
  ): Omit<T, 'tipoSala'> & { tipoSala: TipoSala } {
    return { ...sala, tipoSala: fromPrismaTipoSala(sala.tipoSala) };
  }
}
