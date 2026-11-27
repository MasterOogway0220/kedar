import {
  createPool,
  type Pool,
  type PoolConnection,
  type ResultSetHeader,
} from "mysql2/promise";
import type { Db } from "./admin.ts";

export interface DbConfig {
  host: string;
  port: number;
  name: string;
  user: string;
  pass: string;
  tls: "verify" | "encrypt" | "off";
}

type Runner = Pick<Pool | PoolConnection, "execute">;
const wrap = (c: Runner, tx: Db["tx"]): Db => ({
  q: async <T>(sql: string, args: unknown[] = []) =>
    (await c.execute(sql, args as never))[0] as unknown as T[],
  run: async (sql, args = []) =>
    ((await c.execute(sql, args as never))[0] as ResultSetHeader).affectedRows,
  tx,
});

export function connect(c: DbConfig): Db & { end(): Promise<void> } {
  const pool = createPool({
    host: c.host,
    port: c.port,
    database: c.name,
    user: c.user,
    password: c.pass,
    charset: "utf8mb4",
    dateStrings: true,
    connectionLimit: 3,
    maxIdle: 1,
    idleTimeout: 20_000,
    connectTimeout: 6_000, // small: serverless instances each hold their own
    ssl:
      c.tls === "off" ? undefined : { rejectUnauthorized: c.tls === "verify" },
  });
  const db: Db = wrap(pool, async (fn) => {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const out = await fn(
        wrap(conn, () => {
          throw new Error("no nested transactions");
        }),
      );
      await conn.commit();
      return out;
    } catch (e) {
      await conn.rollback().catch(() => {});
      throw e;
    } finally {
      conn.release();
    }
  });
  return { ...db, end: () => pool.end() };
}
