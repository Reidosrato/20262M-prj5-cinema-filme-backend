import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';

const QUEUE_NAME = 'relatorios-sessoes';

type ReportJobData = Record<string, never>;

type SessionReport = {
  generatedAt: string;
  totalSessoes: number;
  porStatus: Array<{ status: number; quantidade: number }>;
};

@Injectable()
export class RelatoriosService implements OnModuleDestroy {
  private readonly logger = new Logger(RelatoriosService.name);
  private readonly queue: Queue<ReportJobData, SessionReport>;
  private readonly worker: Worker<ReportJobData, SessionReport>;
  private readonly queueConnection: Redis;
  private readonly workerConnection: Redis;

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const redisUrl = config.getOrThrow<string>('REDIS_URL');
    this.queueConnection = this.createConnection(redisUrl);
    this.workerConnection = this.createConnection(redisUrl);
    this.queue = new Queue<ReportJobData, SessionReport>(QUEUE_NAME, {
      connection: this.queueConnection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: { age: 3600, count: 1000 },
        removeOnFail: { age: 86400 },
      },
    });
    this.worker = new Worker<ReportJobData, SessionReport>(
      QUEUE_NAME,
      () => this.criarResumoSessoes(),
      {
        connection: this.workerConnection,
        concurrency: 2,
      },
    );

    this.worker.on('failed', (job, error) => {
      this.logger.error(
        `Falha ao gerar relatório ${job?.id ?? 'desconhecido'}: ${error.message}`,
      );
    });
    this.worker.on('error', (error) => {
      this.logger.error(`Worker de relatórios: ${error.message}`);
    });
  }

  async gerarRelatorioSessoes(): Promise<{ jobId: string; status: 'queued' }> {
    const job = await this.queue.add('resumo-sessoes', {});

    if (!job.id) {
      throw new Error('A fila não retornou o identificador do relatório');
    }

    return { jobId: job.id, status: 'queued' };
  }

  async consultarRelatorioSessoes(jobId: string) {
    const job = await this.queue.getJob(jobId);

    if (!job) {
      throw new NotFoundException(`Relatório ${jobId} não encontrado`);
    }

    const status = await job.getState();

    if (status === 'completed') {
      return {
        jobId,
        status,
        resultado: job.returnvalue,
      };
    }

    if (status === 'failed') {
      return {
        jobId,
        status,
        erro: 'Todas as tentativas de processamento falharam.',
      };
    }

    return { jobId, status };
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([this.worker.close(), this.queue.close()]);
    this.workerConnection.disconnect();
    this.queueConnection.disconnect();
  }

  private async criarResumoSessoes(): Promise<SessionReport> {
    const [totalSessoes, sessoesPorStatus] = await Promise.all([
      this.prisma.sessao.count(),
      this.prisma.sessao.groupBy({
        by: ['status'],
        _count: { _all: true },
        orderBy: { status: 'asc' },
      }),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      totalSessoes,
      porStatus: sessoesPorStatus.map(({ status, _count }) => ({
        status,
        quantidade: _count._all,
      })),
    };
  }

  private createConnection(redisUrl: string): Redis {
    const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
    connection.on('error', (error: Error) => {
      this.logger.error(`Conexão da fila Redis: ${error.message}`);
    });
    return connection;
  }
}
