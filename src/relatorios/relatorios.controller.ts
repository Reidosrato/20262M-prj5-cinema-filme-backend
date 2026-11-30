import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { RelatoriosService } from './relatorios.service';

@Controller('relatorios')
export class RelatoriosController {
  constructor(private readonly relatoriosService: RelatoriosService) {}

  @Post('sessoes')
  @HttpCode(HttpStatus.ACCEPTED)
  gerarRelatorioSessoes() {
    return this.relatoriosService.gerarRelatorioSessoes();
  }

  @Get('sessoes/:jobId')
  consultarRelatorioSessoes(@Param('jobId') jobId: string) {
    return this.relatoriosService.consultarRelatorioSessoes(jobId);
  }
}
