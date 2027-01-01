import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

/** `?moneda=a&moneda=b` llega como arreglo y rompía la petición con un 500. */
@Injectable()
export class TextoPipe implements PipeTransform {
  transform(valor: unknown): string | undefined {
    if (valor === undefined) return undefined;
    if (typeof valor !== 'string' || valor.length > 40) {
      throw new BadRequestException('Parámetro no válido');
    }
    return valor;
  }
}
