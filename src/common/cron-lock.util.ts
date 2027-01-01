import * as fs from 'fs';
import * as path from 'path';

// Mayor que el intervalo máximo del cron (25 min): si el líder deja de
// renovarlo, otra instancia puede tomarlo.
const LOCK_TTL_MS = 35 * 60 * 1000;
const PROPIETARIO = `${process.pid}-${Date.now()}`;

function getLockPath(): string {
  const dbPath = process.env.DATABASE_PATH ?? path.join(process.cwd(), 'data.db');
  return path.join(path.dirname(dbPath), '.cron.lock');
}

function contenido(): string {
  return `${PROPIETARIO}|${Date.now()}`;
}

/**
 * Toma o renueva el lock. Devuelve true si esta instancia puede ejecutar el
 * cron y false si otra lo tiene activo.
 */
export function acquireLock(): boolean {
  const lockPath = getLockPath();

  try {
    // 'wx' falla si el archivo ya existe: creación atómica entre procesos.
    fs.writeFileSync(lockPath, contenido(), { flag: 'wx' });
    return true;
  } catch (error: any) {
    if (error.code !== 'EEXIST') {
      // Error raro (permisos, disco lleno, etc.): no bloqueamos la ejecución.
      return true;
    }

    try {
      const [propietario, marca] = fs.readFileSync(lockPath, 'utf-8').split('|');
      const caducado = Date.now() - Number(marca ?? propietario) > LOCK_TTL_MS;
      if (propietario === PROPIETARIO || caducado) {
        fs.writeFileSync(lockPath, contenido(), { flag: 'w' });
        return true;
      }
    } catch {
      // Si no se puede leer, asumimos que sigue activo.
    }
    return false;
  }
}

export function releaseLock(): void {
  const lockPath = getLockPath();
  try {
    const [propietario] = fs.readFileSync(lockPath, 'utf-8').split('|');
    if (propietario === PROPIETARIO) fs.unlinkSync(lockPath);
  } catch {
    // Si ya no existe, no pasa nada.
  }
}
