import fs from "node:fs";
import path from "node:path";
import type sqlite3 from "sqlite3";

type SqlParam = string | number | null;

const dbPath = process.env.SQLITE_DB_PATH ?? path.join(process.cwd(), "data", "todo.db");

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

let db: sqlite3.Database | null = null;

let initialized = false;
let initializing: Promise<void> | null = null;

async function getDbInstance(): Promise<sqlite3.Database> {
  if (db) {
    return db;
  }

  let sqliteModule: typeof import("sqlite3");

  try {
    sqliteModule = await import("sqlite3");
  } catch (error) {
    throw new Error(
      `Failed to load sqlite3 native binding. Ensure install scripts ran and Node.js version is compatible. ${String(error)}`,
    );
  }

  const sqliteLib =
    (sqliteModule as unknown as { default?: typeof import("sqlite3") }).default ??
    (sqliteModule as unknown as typeof import("sqlite3"));
  const sqlite = sqliteLib.verbose();
  db = new sqlite.Database(dbPath);
  return db;
}

async function exec(sql: string): Promise<void> {
  const dbInstance = await getDbInstance();

  return new Promise((resolve, reject) => {
    dbInstance.exec(sql, (error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

export async function ensureDbInitialized(): Promise<void> {
  if (initialized) {
    return;
  }

  if (!initializing) {
    initializing = exec(`
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS todos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        completed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_todos_user_id ON todos(user_id);
    `)
      .then(() => {
        initialized = true;
      })
      .finally(() => {
        if (!initialized) {
          initializing = null;
        }
      });
  }

  await initializing;
}

export function run(
  sql: string,
  params: SqlParam[] = [],
): Promise<{ lastID: number; changes: number }> {
  return getDbInstance().then(
    (dbInstance) =>
      new Promise((resolve, reject) => {
        dbInstance.run(sql, params, function onRun(error) {
          if (error) {
            reject(error);
            return;
          }

          resolve({ lastID: this.lastID, changes: this.changes });
        });
      }),
  );
}

export function get<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
  return getDbInstance().then(
    (dbInstance) =>
      new Promise((resolve, reject) => {
        dbInstance.get<T>(sql, params, (error, row) => {
          if (error) {
            reject(error);
            return;
          }

          resolve(row);
        });
      }),
  );
}

export function all<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
  return getDbInstance().then(
    (dbInstance) =>
      new Promise((resolve, reject) => {
        dbInstance.all<T>(sql, params, (error, rows) => {
          if (error) {
            reject(error);
            return;
          }

          resolve(rows);
        });
      }),
  );
}

export function getDbPath(): string {
  return dbPath;
}
