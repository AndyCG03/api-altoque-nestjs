import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { TasasHistoryService } from './tasas-history.service';
import { TextoPipe } from '../common/texto.pipe';
import { MercadoService } from '../mercado/mercado.service';

@ApiTags('tasas')
@Controller('tasas')
export class TasasController {
  constructor(
    private readonly tasasHistoryService: TasasHistoryService,
    private readonly mercado: MercadoService,
  ) {}

  @ApiOperation({
    summary: 'Obtener las últimas tasas guardadas',
    description:
      'Formato de la v1, para apps ya instaladas. Las nuevas usan /v2/tasas.',
  })
  @ApiOkResponse({
    description: 'Último snapshot de tasas guardado.',
  })
  @ApiBadRequestResponse({
    description: 'Todavía no hay ningún snapshot guardado.',
  })
  @Get()
  async getTasas() {
    await this.mercado.asegurarTasas();
    const snapshot = this.tasasHistoryService.getUltimoSnapshot();

    if (!snapshot) {
      throw new BadRequestException(
        'Aún no hay datos guardados. Espera al próximo snapshot del cron.',
      );
    }

    const monedas = Object.keys(snapshot.tasas);
    const tendencias = this.tasasHistoryService.getTendencias(monedas);

    return {
      fecha: snapshot.fecha,
      ultima_actualizacion: snapshot.fecha,
      tasas: snapshot.tasas,
      tendencias,
    };
  }

  @ApiOperation({
    summary: 'Obtener histórico de una moneda',
    description:
      'Devuelve una serie de puntos { fecha, valor } para graficar la variación de una moneda en un rango determinado.',
  })
  @ApiQuery({
    name: 'moneda',
    required: true,
    example: 'USD',
  })
  @ApiQuery({
    name: 'desde',
    required: true,
    example: '2026-06-01',
  })
  @ApiQuery({
    name: 'hasta',
    required: true,
    example: '2026-07-01',
  })
  @ApiQuery({
    name: 'solo_cambios',
    required: false,
    example: 'true',
    description:
      'Si es true, filtra puntos consecutivos con el mismo valor (solo devuelve cuando hay cambio).',
  })
  @ApiQuery({
    name: 'incluir_variacion',
    required: false,
    example: 'true',
    description:
      'Si es true, incluye un campo variacion con el cálculo de variación en el rango.',
  })
  @ApiOkResponse({
    description: 'Lista ordenada de puntos para graficar.',
  })
  @Get('historial')
  async getHistorial(
    @Query('moneda', TextoPipe) moneda?: string,
    @Query('desde', TextoPipe) desde?: string,
    @Query('hasta', TextoPipe) hasta?: string,
    @Query('solo_cambios', TextoPipe) soloCambios?: string,
    @Query('incluir_variacion', TextoPipe) incluirVariacion?: string,
  ) {
    if (!moneda || !desde || !hasta) {
      throw new BadRequestException('Debes enviar moneda, desde y hasta');
    }

    const desdeDate = new Date(desde);
    const hastaDate = new Date(hasta);

    if (Number.isNaN(desdeDate.getTime()) || Number.isNaN(hastaDate.getTime())) {
      throw new BadRequestException('Las fechas desde y hasta no son válidas');
    }

    hastaDate.setUTCHours(23, 59, 59, 999);
    const monedaNorm = moneda.toUpperCase();

    const datos = this.tasasHistoryService.getHistorial(
      monedaNorm,
      desdeDate,
      hastaDate,
      soloCambios === 'true',
    );

    const response: Record<string, unknown> = { datos };

    if (incluirVariacion === 'true') {
      response.variacion = this.tasasHistoryService.getVariacion(
        monedaNorm,
        desdeDate,
        hastaDate,
      );
    }

    return response;
  }

  @ApiOperation({
    summary: 'Calcular variación de una moneda',
    description:
      'Calcula el valor inicial, final, variación absoluta y porcentaje en un rango de fechas.',
  })
  @ApiQuery({
    name: 'moneda',
    required: true,
    example: 'USD',
  })
  @ApiQuery({
    name: 'desde',
    required: true,
    example: '2026-06-01',
  })
  @ApiQuery({
    name: 'hasta',
    required: true,
    example: '2026-07-01',
  })
  @ApiBadRequestResponse({
    description: 'Parámetros inválidos o faltantes.',
  })
  @Get('variacion')
  async getVariacion(
    @Query('moneda', TextoPipe) moneda?: string,
    @Query('desde', TextoPipe) desde?: string,
    @Query('hasta', TextoPipe) hasta?: string,
  ) {
    if (!moneda || !desde || !hasta) {
      throw new BadRequestException('Debes enviar moneda, desde y hasta');
    }

    const desdeDate = new Date(desde);
    const hastaDate = new Date(hasta);

    if (Number.isNaN(desdeDate.getTime()) || Number.isNaN(hastaDate.getTime())) {
      throw new BadRequestException('Las fechas desde y hasta no son válidas');
    }

    hastaDate.setUTCHours(23, 59, 59, 999);

    const variacion = this.tasasHistoryService.getVariacion(
      moneda.toUpperCase(),
      desdeDate,
      hastaDate,
    );

    if (!variacion) {
      throw new BadRequestException(
        'No hay datos históricos para la moneda y el rango indicado',
      );
    }

    return variacion;
  }

  @ApiOperation({
    summary: 'Diagnóstico de la base de datos',
    description:
      'Muestra cuántos registros hay guardados y el rango de fechas cubierto. Útil para verificar que el histórico no se está perdiendo entre reinicios.',
  })
  @Get('debug/db-info')
  getDbInfo() {
    return this.tasasHistoryService.getDbInfo();
  }
}