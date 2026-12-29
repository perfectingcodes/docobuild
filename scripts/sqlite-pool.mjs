// In-memory stand-in for the Postgres pool, for tests and the local preview only. Data is gone when the process stops.
import { DatabaseSync } from 'node:sqlite';
export function sqlitePool() {
  const db = new DatabaseSync(':memory:');
  db.exec("ATTACH ':memory:' AS public");
  return { async query(sql, args = []) { return { rows: db.prepare(sql).all(Object.fromEntries(args.map((v, i) => ['$' + (i + 1), v]))) }; } };
}
