import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TextoPipe } from '../common/texto.pipe';
import { MercadoService } from './mercado.service';

@ApiTags('v2')
@Controller('v2')
export class V2Controller {
  constructor(private readonly mercado: MercadoService) {}

  @ApiOperation({
    summary: 'Todas las tasas del mercado informal',
    description:
      'Datos de elTOQUE (v2) con la variación frente al cierre del día anterior.',
  })
  @Get('tasas')
  tasas() {
    return this.mercado.tasas();
  }

  @ApiOperation({ summary: 'Una tasa por día, hasta 90 días' })
  @ApiQuery({ name: 'moneda', required: false, example: 'USD' })
  @ApiQuery({ name: 'dias', required: false, example: 30 })
  @Get('historico')
  historico(
    @Query('moneda', TextoPipe) moneda?: string,
    @Query('dias', TextoPipe) dias?: string,
  ) {
    const n = dias === undefined ? 90 : Number(dias);
    if (!Number.isInteger(n) || n < 1 || n > 90) {
      throw new BadRequestException('dias debe ser un entero entre 1 y 90');
    }
    return this.mercado.historico(moneda?.toUpperCase(), n);
  }

  @ApiOperation({ summary: 'Tasas de bancos, CADECA y BCC' })
  @Get('tasas-formales')
  formales() {
    return this.mercado.formales();
  }
}
