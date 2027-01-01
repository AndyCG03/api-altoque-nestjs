export type TipoMoneda = 'divisa' | 'metodo_pago' | 'cripto';

export interface TasaEltoque {
  moneda: string;
  nombre: string;
  tipo: TipoMoneda;
  valor: number;
  calculo: 'mediana' | 'ema';
}

export interface TasasEltoque {
  fecha: string;
  hora: string;
  zona_horaria: string;
  ventana?: { desde: string; hasta: string };
  tasas: TasaEltoque[];
}

export interface DiaHistorico {
  fecha: string;
  valor: number;
  calculo?: 'mediana' | 'ema';
  mediana?: number;
}

export interface SerieHistorica {
  moneda: string;
  nombre: string;
  tipo: TipoMoneda;
  dias: DiaHistorico[];
}

export interface HistoricoEltoque {
  desde: string;
  hasta: string;
  zona_horaria: string;
  monedas: SerieHistorica[];
}

export interface FormalesEltoque {
  fecha_consulta: string;
  oficial_bcc: {
    fecha: string;
    tasas: Record<string, { tasa: number; tasa_poblacion: number | null }>;
  } | null;
  instituciones: Array<{
    id: string;
    nombre: string;
    modalidad: string | null;
    fecha: string;
    tasas: Record<string, { compra: number; venta: number }>;
  }>;
}
