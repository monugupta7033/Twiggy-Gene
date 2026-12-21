/**
 * Tiny Postgres adapter. With DATABASE_URL -> node-postgres (Neon etc.).
 * Without it -> embedded PGlite (real Postgres in WASM), used for local dev and tests.
 * All app code uses plain parameterised SQL through the same two methods: query() and tx().
 * The schema is created and the dataset auto-seeded on first use (idempotent).
 */
import fs from "node:fs";
import path from "node:path";
import restaurantsData from "../data/restaurants.json";
import dishesData from "../data/dishes.json";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;
export interface Queryable {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
}
export interface Db extends Queryable {
  exec(sql: string): Promise<void>;
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  kind: "pg" | "pglite";
}

const SCHEMA = fs.readFileSync(path.join(process.cwd(), "lib", "schema.sql"), "utf8");

async function makePg(url: string): Promise<Db> {
  const { Pool } = await import("pg");
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.PG_POOL_MAX ?? 5),
    ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false },
  });
  return {
    kind: "pg",
    async query<T>(sql: string, params: unknown[] = []) {
      return (await pool.query(sql, params)).rows as T[];
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
    async tx<T>(fn: (q: Queryable) => Promise<T>) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const out = await fn({ query: async <R>(s: string, p: unknown[] = []) => (await client.query(s, p)).rows as R[] });
        await client.query("COMMIT");
        return out;
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
  };
}

async function makePglite(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = process.env.PGLITE_DIR ? new PGlite(process.env.PGLITE_DIR) : new PGlite();
  await db.waitReady;
  const q = async <T>(sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as T[];
  return {
    kind: "pglite",
    query: q,
    async exec(sql: string) {
      await db.exec(sql);
    },
    async tx<T>(fn: (q: Queryable) => Promise<T>) {
      return db.transaction(async (t) => fn({ query: async <R>(s: string, p: unknown[] = []) => (await t.query(s, p)).rows as R[] }));
    },
  };
}

export async function seed(db: Db) {
  await db.exec(SCHEMA);
  const [{ n }] = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM restaurants");
  if (n >= restaurantsData.length) return;
  await db.query(
    `INSERT INTO restaurants (id,name,city,cuisine,description,lat,lng,rating,open_hours,is_open,price_band)
     SELECT id,name,city,cuisine,description,lat,lng,rating,open_hours,is_open,price_band
     FROM jsonb_to_recordset($1::jsonb) AS x(id text,name text,city text,cuisine text,description text,lat float8,lng float8,
       rating float8,open_hours text,is_open boolean,price_band int)
     ON CONFLICT (id) DO NOTHING`,
    [JSON.stringify(restaurantsData)],
  );
  for (let i = 0; i < dishesData.length; i += 1000) {
    await db.query(
      `INSERT INTO dishes (id,restaurant_id,name,veg_type,jain_friendly,spice_level,allergens,price,prep_minutes,rating)
       SELECT id,restaurant_id,name,veg_type,jain_friendly,spice_level,allergens,price,prep_minutes,rating
       FROM jsonb_to_recordset($1::jsonb) AS x(id text,restaurant_id text,name text,veg_type text,jain_friendly boolean,
         spice_level int,allergens jsonb,price int,prep_minutes int,rating float8)
       ON CONFLICT (id) DO NOTHING`,
      [JSON.stringify(dishesData.slice(i, i + 1000))],
    );
  }
}

const g = globalThis as unknown as { __twiggyDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!g.__twiggyDb) {
    g.__twiggyDb = (async () => {
      const db = process.env.DATABASE_URL ? await makePg(process.env.DATABASE_URL) : await makePglite();
      await seed(db);
      return db;
    })();
    g.__twiggyDb.catch(() => {
      g.__twiggyDb = undefined;
    });
  }
  return g.__twiggyDb;
}

/** Tests: fresh in-memory database. */
export async function resetDbForTests() {
  delete process.env.DATABASE_URL;
  g.__twiggyDb = undefined;
  return getDb();
}
