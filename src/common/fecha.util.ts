/**
 * elTOQUE publica fechas y horas "de pared" de La Habana, sin zona horaria.
 * Estas utilidades las convierten a instantes reales (ISO 8601 con offset).
 */
export const ZONA_HABANA = 'America/Havana';

const formato = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HABANA,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

function partes(instante: Date) {
  const p = Object.fromEntries(
    formato.formatToParts(instante).map((x) => [x.type, x.value]),
  );
  return {
    fecha: `${p.year}-${p.month}-${p.day}`,
    hora: `${p.hour}:${p.minute}:${p.second}`,
  };
}

function offsetMs(instante: Date): number {
  const { fecha, hora } = partes(instante);
  const pared = Date.parse(`${fecha}T${hora}Z`);
  return pared - Math.floor(instante.getTime() / 1000) * 1000;
}

export function fechaEnHabana(instante: Date = new Date()): string {
  return partes(instante).fecha;
}

/** ('2026-12-31', '19:01:20') -> '2026-12-31T19:01:20-05:00' */
export function isoDesdeHabana(fecha: string, hora: string): string {
  const pared = Date.parse(`${fecha}T${hora}Z`);
  const aproximado = new Date(pared - offsetMs(new Date(pared)));
  const offset = offsetMs(aproximado);
  const signo = offset <= 0 ? '-' : '+';
  const minutos = Math.abs(offset) / 60000;
  const hh = String(Math.floor(minutos / 60)).padStart(2, '0');
  const mm = String(minutos % 60).padStart(2, '0');
  return `${fecha}T${hora}${signo}${hh}:${mm}`;
}

export function isoAhoraEnHabana(instante: Date = new Date()): string {
  const { fecha, hora } = partes(instante);
  return isoDesdeHabana(fecha, hora);
}
