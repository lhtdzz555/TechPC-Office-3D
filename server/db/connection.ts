import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { DatabaseSync } from 'node:sqlite';
import type { AppMode } from '../../shared/types.js';
import { initializeSchema } from './schema.js';
import { seedDatabase } from './seed.js';

const require = createRequire(import.meta.url);
const { DatabaseSync: SqliteDatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');

export interface DbManagerOptions {
  dataDir?: string;
  inMemory?: boolean;
}

class DatabaseManager {
  private simDb: DatabaseSync | null = null;
  private liveDb: DatabaseSync | null = null;
  private dataDir: string;
  private inMemory: boolean;

  constructor(options: DbManagerOptions = {}) {
    this.dataDir = options.dataDir ?? process.env.DATA_DIR ?? path.resolve(process.cwd(), 'data');
    this.inMemory = options.inMemory ?? false;
  }

  public configure(options: DbManagerOptions): void {
    this.closeAll();
    if (options.dataDir !== undefined) this.dataDir = options.dataDir;
    if (options.inMemory !== undefined) this.inMemory = options.inMemory;
  }

  private openAndInit(mode: AppMode): DatabaseSync {
    let db: DatabaseSync;
    if (this.inMemory) {
      db = new SqliteDatabaseSync(':memory:');
    } else {
      fs.mkdirSync(this.dataDir, { recursive: true });
      const fileName = mode === 'SIMULATION' ? 'techpc_sim.db' : 'techpc_live.db';
      const fullPath = path.join(this.dataDir, fileName);
      db = new SqliteDatabaseSync(fullPath);
      db.exec('PRAGMA journal_mode = WAL;');
    }
    db.exec('PRAGMA foreign_keys = ON;');
    initializeSchema(db);
    seedDatabase(db, mode);
    return db;
  }

  public getDb(mode: AppMode = 'SIMULATION'): DatabaseSync {
    if (mode === 'LIVE') {
      if (!this.liveDb) {
        this.liveDb = this.openAndInit('LIVE');
      }
      return this.liveDb;
    }
    if (!this.simDb) {
      this.simDb = this.openAndInit('SIMULATION');
    }
    return this.simDb;
  }

  public resetSimulation(): DatabaseSync {
    if (this.simDb) {
      this.simDb.close();
      this.simDb = null;
    }
    if (!this.inMemory) {
      const simPath = path.join(this.dataDir, 'techpc_sim.db');
      for (const suffix of ['', '-wal', '-shm']) {
        const target = `${simPath}${suffix}`;
        if (fs.existsSync(target)) {
          fs.unlinkSync(target);
        }
      }
    }
    return this.getDb('SIMULATION');
  }

  public backupDatabase(mode: AppMode, backupDir?: string): { filePath: string; sizeBytes: number } {
    const db = this.getDb(mode);
    const dir = backupDir ?? process.env.BACKUP_DIR ?? path.resolve(process.cwd(), 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `techpc_${mode.toLowerCase()}_${stamp}.db`;
    const dest = path.join(dir, fileName);
    const escapedDest = dest.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escapedDest}'`);
    const stat = fs.statSync(dest);
    return { filePath: dest, sizeBytes: stat.size };
  }

  public closeAll(): void {
    if (this.simDb) {
      this.simDb.close();
      this.simDb = null;
    }
    if (this.liveDb) {
      this.liveDb.close();
      this.liveDb = null;
    }
  }
}

export const dbManager = new DatabaseManager();

const deferred=new WeakMap<DatabaseSync,Array<()=>void>>();
export function afterCommit(db:DatabaseSync,emit:()=>void){
  const queue=deferred.get(db);
  if(queue)queue.push(emit);
  else emit();
}

export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  // Stock operations inside a case transition share its rollback boundary.
  if (db.isTransaction) return fn();
  db.exec('BEGIN IMMEDIATE');
  const queue:Array<()=>void>=[];
  deferred.set(db,queue);
  try {
    const result = fn();
    db.exec('COMMIT');
    deferred.delete(db);
    for(const emit of queue)emit();
    return result;
  } catch (err) {
    deferred.delete(db);
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    throw err;
  }
}
