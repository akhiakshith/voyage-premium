// Run (CI does this in .github/workflows/ci.yml):
//   npm i --no-save --prefix /tmp/pglite @electric-sql/pglite
//   cp supabase/tests/rls_collaboration.check.mjs /tmp/pglite/ && node /tmp/pglite/rls_collaboration.check.mjs supabase/migrations
// PGlite has no pgTAP/pgcrypto, so this uses a minimal auth/digest shim. It complements, not replaces, `supabase test db`.
// Applies VOYAGE migrations to an in-process Postgres (PGlite) with a minimal
// Supabase auth shim, then checks collaboration RLS behaviour.
// Usage: node rls_test.mjs <migrations_dir>
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
const db = new PGlite();

await db.exec(`
  create role authenticated nologin;
  create role anon nologin;
  create schema auth; create schema extensions; create schema storage;
  grant usage on schema public, auth, extensions to authenticated;
  grant usage on schema public to anon;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select jsonb_build_object('email', current_setting('request.jwt.claim.email', true)) $$;
  grant execute on function auth.uid(), auth.jwt() to authenticated;
  -- pgcrypto digest shim (PGlite has no pgcrypto); sha256 is available natively.
  create function extensions.digest(t text, alg text) returns bytea language sql immutable as
    $$ select sha256(convert_to(t, 'UTF8')) $$;
  grant execute on function extensions.digest(text, text) to authenticated;
  create table storage.buckets (id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (name text, bucket_id text);
  create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
`);

for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  const sql = readFileSync(join(dir, file), "utf8")
    .replace(/create extension[^;]*;/gi, "")
    .replace(/alter table storage\.objects[^;]*;/gi, "");
  try {
    await db.exec(sql);
  } catch (e) {
    console.log(`MIGRATION FAILED ${file}: ${e.message}`);
    process.exit(1);
  }
}

const owner = "11111111-1111-1111-1111-111111111111";
const editor = "22222222-2222-2222-2222-222222222222";
const stranger = "33333333-3333-3333-3333-333333333333";
await db.exec(`insert into auth.users (id, email) values
  ('${owner}','owner@x.com'),('${editor}','editor@x.com'),('${stranger}','s@x.com');`);

async function as(user, email, sql) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);
                 select set_config('request.jwt.claim.email', '${email}', false);`);
  try { return await db.query(sql); } finally { await db.exec("reset role;"); }
}

async function asAnon(sql) {
  await db.exec("set role anon; select set_config('request.jwt.claim.sub', '', false);");
  try { return await db.query(sql); } finally { await db.exec("reset role;"); }
}

const results = [];
const check = (name, ok) => { results.push([name, ok]); console.log(`${ok ? "PASS" : "FAIL"}  ${name}`); };

const created = await as(owner, "owner@x.com",
  `insert into public.trips (user_id, title, destination) values ('${owner}', 'Kyoto', 'Japan') returning id`);
const tripId = created.rows[0].id;
check("owner can create a trip", !!tripId);

// Owner invites editor, editor accepts using the raw token.
const token = "a".repeat(40);
await as(owner, "owner@x.com", `insert into public.trip_invitations (trip_id, invited_email, role, token_hash, invited_by)
  values ('${tripId}', 'editor@x.com', 'editor', encode(sha256(convert_to('${token}','UTF8')),'hex'), '${owner}')`);
const accepted = await as(editor, "editor@x.com", `select public.accept_trip_invitation('${token}') as id`);
check("editor can accept invitation", accepted.rows[0].id === tripId);

const seen = await as(editor, "editor@x.com", `select id from public.trips where id='${tripId}'`);
check("editor can read shared trip", seen.rows.length === 1);

const upd = await as(editor, "editor@x.com",
  `update public.trips set title='Kyoto (edited)' where id='${tripId}' returning id`);
check("editor can update shared trip", upd.rows.length === 1);

const hijack = await as(editor, "editor@x.com",
  `update public.trips set user_id='${editor}' where id='${tripId}' returning id`).catch(() => ({ rows: [] }));
check("editor cannot take ownership", hijack.rows.length === 0);

const strangerSees = await as(stranger, "s@x.com", `select id from public.trips where id='${tripId}'`);
check("stranger cannot read trip", strangerSees.rows.length === 0);

const strangerUpd = await as(stranger, "s@x.com", `update public.trips set title='x' where id='${tripId}' returning id`);
check("stranger cannot update trip", strangerUpd.rows.length === 0);

const strangerDel = await as(editor, "editor@x.com", `delete from public.trips where id='${tripId}' returning id`);
check("editor cannot delete trip", strangerDel.rows.length === 0);

const replay = await as(stranger, "s@x.com", `select public.accept_trip_invitation('${token}') as id`).then(() => true).catch(() => false);
check("invitation cannot be accepted by another email", replay === false);

// Share links
const shareToken = "Ab3_dE5-fG7hJ9kL1mN2pQ";
const ownerShare = await as(owner, "owner@x.com",
  `update public.trips set share_token='${shareToken}', shared_at=now() where id='${tripId}' returning id`);
check("owner can create a share link", ownerShare.rows.length === 1);

const editorShare = await as(editor, "editor@x.com",
  `update public.trips set share_token=null where id='${tripId}' returning id`).then(() => true).catch(() => false);
check("editor cannot stop or change sharing", editorShare === false);

const anonRead = await asAnon(`select title from public.get_shared_trip('${shareToken}')`);
check("anyone with the link can read the shared trip", anonRead.rows.length === 1 && anonRead.rows[0].title === "Kyoto (edited)");

const anonWrong = await asAnon(`select title from public.get_shared_trip('${"Z".repeat(22)}')`);
check("a wrong token returns nothing", anonWrong.rows.length === 0);

const anonTable = await asAnon(`select id from public.trips`).then((r) => r.rows.length).catch(() => 0);
check("anonymous users cannot read the trips table", anonTable === 0);

const badToken = await as(owner, "owner@x.com",
  `update public.trips set share_token='short' where id='${tripId}' returning id`).then(() => true).catch(() => false);
check("share tokens must be long and random-looking", badToken === false);

await as(owner, "owner@x.com", `update public.trips set share_token=null, shared_at=null where id='${tripId}'`);
const afterStop = await asAnon(`select title from public.get_shared_trip('${shareToken}')`);
check("stopping sharing kills the link", afterStop.rows.length === 0);

process.exit(results.every(([, ok]) => ok) ? 0 : 2);
