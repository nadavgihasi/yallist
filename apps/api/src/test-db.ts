import { randomBytes } from 'node:crypto';

import postgres, { type Sql } from 'postgres';

import { createApp } from './app';
import { createAuth } from './auth';
import type { Db } from './db/client';
import type { Publish } from './realtime';
import type { FeedbackConfig } from './routes/feedback';
import type { ReceiptStore } from './receipts';
import { localReceiptStore } from './receipts-local';

/** Postgres server for DB tests; CI provides one. Tests that need it skip without it. */
export const DATABASE_URL = process.env.DATABASE_URL;

/**
 * Creates an empty, throwaway database on DATABASE_URL's server. `snapshot`: with repeatable read,
 * the nearest Postgres has to DSQL, where a transaction doesn't see what committed since it began
 * and only writing the same row makes two of them conflict.
 */
export async function createTestDatabase({ snapshot = false } = {}) {
  const name = `yallist_test_${randomBytes(4).toString('hex')}`;
  const admin = postgres(DATABASE_URL!, { onnotice: () => {} });
  await admin.unsafe(`create database ${name}`);
  const url = new URL(DATABASE_URL!);
  url.pathname = `/${name}`;
  const sql = postgres(url.href, {
    onnotice: () => {},
    ...(snapshot && { connection: { default_transaction_isolation: 'repeatable read' } }),
  });
  return {
    sql,
    async drop() {
      await sql.end();
      await admin.unsafe(`drop database ${name}`);
      await admin.end();
    },
  };
}

/**
 * The foreign keys in the migrated database, one row per column (a key over several columns
 * gives a row for each), read from the Postgres catalog rather than the Drizzle schema: the
 * migrations in drizzle/ are what production runs.
 */
export const foreignKeys = (sql: Sql) => sql<
  { table: string; column: string; refTable: string; refColumn: string }[]
>`
  select cl.relname as "table", a.attname as "column",
    rcl.relname as "refTable", ra.attname as "refColumn"
  from pg_constraint c
  join pg_class cl on cl.oid = c.conrelid
  join pg_namespace n on n.oid = cl.relnamespace
  join pg_class rcl on rcl.oid = c.confrelid
  cross join lateral unnest(c.conkey, c.confkey) as k(col, refcol)
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.col
  join pg_attribute ra on ra.attrelid = c.confrelid and ra.attnum = k.refcol
  where c.contype = 'f' and n.nspname = 'public'
  order by 1, 2`;

/**
 * Every primary key, unique constraint and unique index in the migrated database, with its key
 * columns sorted by name. INCLUDE columns aren't key columns, so they're left out; an expression
 * in the key shows as '(expression)', so it can't vanish from a comparison.
 */
export const uniqueKeys = (sql: Sql) => sql<{ table: string; name: string; columns: string[] }[]>`
  select cl.relname as "table", ic.relname as "name",
    array_agg(coalesce(a.attname::text, '(expression)') order by a.attname) as "columns"
  from pg_index i
  join pg_class cl on cl.oid = i.indrelid
  join pg_class ic on ic.oid = i.indexrelid
  join pg_namespace n on n.oid = cl.relnamespace
  cross join lateral unnest(i.indkey::int2[]) with ordinality as k(attnum, position)
  left join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum and k.attnum <> 0
  where i.indisunique and n.nspname = 'public' and k.position <= i.indnkeyatts
  group by 1, 2
  order by 1, 2`;

/** Better Auth with test config. */
export const testAuth = (db: Db, photos?: ReceiptStore) =>
  createAuth(db, {
    photos,
    baseURL: 'http://localhost:3000',
    webURL: 'http://localhost:8081',
    secret: 'test-secret-at-least-32-characters-long',
    google: { clientId: 'test', clientSecret: 'test' },
  });

/** In-memory receipts bucket; tests upload through its `routes`. */
export const testReceipts = () => localReceiptStore('http://receipts.test');

/** The app with test auth config; realtime events go to `publish`, feedback isn't sent to GitHub. */
export const testApp = (
  db: Db,
  publish: Publish = async () => {},
  feedback: FeedbackConfig = { stage: 'test' },
  receipts = testReceipts().store,
) => createApp(testAuth(db, receipts), db, publish, feedback, receipts);

/** A new guest user, with the headers that authenticate as them. */
export async function signInAsGuest(app: ReturnType<typeof testApp>, name: string) {
  const res = await app.request('/api/auth/sign-in/anonymous', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (res.status !== 200) throw new Error(`Guest sign-in failed: ${res.status}`);
  const body = (await res.json()) as { token: string; user: { id: string } };
  return {
    id: body.user.id,
    token: body.token,
    headers: { authorization: `Bearer ${body.token}` },
  };
}
