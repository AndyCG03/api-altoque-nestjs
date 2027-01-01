import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import initSqlJs from 'sql.js';
import * as fs from 'fs';
import * as path from 'path';

interface Row {
  [column: string]: unknown;
}

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private db!: ReturnType<typeof initSqlJs> extends Promise<infer P>
    ? P extends { Database: new (...args: never[]) => infer D }
      ? D
      : never
    : never;
  private dbPath!: string;

  // Debounce de escritura: evita bloquear el event loop escribiendo el
  // archivo completo en cada commit. Varias escrituras seguidas (por
  // ejemplo, varias monedas del mismo snapshot) se agrupan en un solo write.
  private persistTimer: NodeJS.Timeout | null = null;
  private pendingPersist = false;
  private readonly PERSIST_DEBOUNCE_MS = 500;

  async onModuleInit() {
    const SQL = await initSqlJs();

    this.dbPath = process.env.DATABASE_PATH ?? path.join(process.cwd(), 'data.db');
    this.logger.log(`Abriendo base de datos: ${this.dbPath}`);

    const dbDir = path.dirname(this.dbPath);
    fs.mkdirSync(dbDir, { recursive: true });

    if (fs.existsSync(this.dbPath)) {
      const buffer = fs.readFileSync(this.dbPath);
      this.db = new SQL.Database(buffer);
    } else {
      this.db = new SQL.Database();
    }

    this.db.exec(`CREATE TABLE IF NOT EXISTS tasas_historica (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      moneda TEXT NOT NULL,
      valor REAL NOT NULL,
      fecha TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`);

    this.db.exec(
      'CREATE INDEX IF NOT EXISTS idx_moneda_fecha ON tasas_historica (moneda, fecha)',
    );

    this.db.exec(`CREATE TABLE IF NOT EXISTS cache (
      clave TEXT PRIMARY KEY,
      json TEXT NOT NULL,
      actualizado_at INTEGER NOT NULL
    )`);

    this.persistSync();
  }

  onModuleDestroy() {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    // Al apagar sí queremos garantizar que se escriba antes de cerrar.
    this.persistSync();
    this.db.close();
  }

  /**
   * Escritura asíncrona y agrupada (debounce). Úsala en el flujo normal
   * (cron, inserciones) para no bloquear el event loop mientras atiende
   * peticiones HTTP como GET /tasas.
   */
  persist(): void {
    this.pendingPersist = true;
    if (this.persistTimer) return;

    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      if (!this.pendingPersist) return;
      this.pendingPersist = false;
      this.writeToDisk();
    }, this.PERSIST_DEBOUNCE_MS);
  }

  /**
   * Escritura inmediata y síncrona. Solo para el arranque y el apagado
   * del módulo, donde sí necesitamos garantizar el flush antes de continuar.
   */
  private persistSync(): void {
    const data = this.db.export();
    fs.writeFileSync(this.dbPath, Buffer.from(data));
  }

  private writeToDisk(): void {
    const data = this.db.export();
    fs.writeFile(this.dbPath, Buffer.from(data), (err) => {
      if (err) {
        this.logger.error('Error escribiendo la base de datos en disco', err);
      }
    });
  }

  queryAll(sql: string, params: (number | string | null)[] = []): Row[] {
    const stmt = this.db.prepare(sql);
    stmt.bind(params);
    const rows: Row[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as Row);
    }
    stmt.free();
    return rows;
  }

  queryOne(sql: string, params: (number | string | null)[] = []): Row | null {
    const stmt = this.db.prepare(sql);
    stmt.bind(params);
    const row = stmt.step() ? (stmt.getAsObject() as Row) : null;
    stmt.free();
    return row;
  }

  exec(sql: string, params: (number | string | null)[] = []): void {
    this.db.run(sql, params);
  }

  leerCache(clave: string): { json: string; actualizadoAt: number } | null {
    const fila = this.queryOne(
      'SELECT json, actualizado_at FROM cache WHERE clave = ?',
      [clave],
    );
    if (!fila) return null;
    return {
      json: fila.json as string,
      actualizadoAt: fila.actualizado_at as number,
    };
  }

  guardarCache(clave: string, json: string, actualizadoAt: number): void {
    this.exec(
      'INSERT OR REPLACE INTO cache (clave, json, actualizado_at) VALUES (?, ?, ?)',
      [clave, json, actualizadoAt],
    );
    this.persist();
  }

  begin(): void {
    this.db.run('BEGIN');
  }

  commit(): void {
    this.db.run('COMMIT');
    // En producción priorizamos durabilidad sobre latencia: cada snapshot
    // se escribe inmediatamente para evitar perder datos en reinicios/redeploys.
    this.persistSync();
  }
}
