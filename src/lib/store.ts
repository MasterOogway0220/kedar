// Connects the environment to the database once per server instance. Null until the database settings are present.
import {
  DB_HOST,
  DB_NAME,
  DB_PASS,
  DB_PORT,
  DB_TLS,
  DB_USER,
} from "astro:env/server";
import type { Db } from "./admin";
import { connect } from "./db";
import { port, tls } from "./settings";
export { port } from "./settings";

let db: Db | null | undefined;
export function store(): Db | null {
  if (db === undefined)
    db =
      DB_HOST && DB_NAME && DB_USER && DB_PASS
        ? connect({
            host: DB_HOST,
            port: port(DB_PORT, 3306, "DB_PORT"),
            name: DB_NAME,
            user: DB_USER,
            pass: DB_PASS,
            tls: tls(DB_TLS),
          })
        : null;
  return db;
}
