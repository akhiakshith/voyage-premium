// ORBIT schema checks. Same PGlite harness as rls_collaboration.check.mjs. Run (CI does this in .github/workflows/ci.yml):
//   npm i --no-save --prefix /tmp/pglite @electric-sql/pglite
//   cp supabase/tests/orbit_rls.check.mjs /tmp/pglite/ && node /tmp/pglite/orbit_rls.check.mjs supabase/migrations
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

const user = "11111111-1111-1111-1111-111111111111";
await db.exec(`insert into auth.users (id, email) values ('${user}','u@x.com');`);

async function as(sql) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`);
  try { return await db.query(sql); } finally { await db.exec("reset role;"); }
}
async function asAnon(sql) {
  await db.exec("set role anon; select set_config('request.jwt.claim.sub', '', false);");
  try { return await db.query(sql); } finally { await db.exec("reset role;"); }
}
const fails = (p) => p.then(() => false).catch(() => true);

const results = [];
const check = (name, ok) => { results.push([name, ok]); console.log(`${ok ? "PASS" : "FAIL"}  ${name}`); };

// Seed as the superuser (stands in for the backend's service role, which bypasses RLS).
const pub = (await db.query(`insert into public.orbit_entities (type,name,normalized_name,country,lat,lon,status,dedupe_key,quality)
  values ('destination','Goa','goa','India',15.3,74.0,'published','destination|goa|india|15.3,74.0',0.8) returning id`)).rows[0].id;
const draft = (await db.query(`insert into public.orbit_entities (type,name,normalized_name,country,status,dedupe_key)
  values ('destination','Secret Draft','secret draft','India','draft','destination|secret draft|india|none') returning id`)).rows[0].id;
await db.exec(`insert into public.orbit_evidence (entity_id,field,value,source_url,authority) values
  ('${pub}','best_months','[11,12,1,2]','https://tourism.example/goa','official'),
  ('${draft}','best_months','[1]','https://tourism.example/draft','official');
  insert into public.orbit_features (entity_id,name,value,origin) values ('${pub}','month_suitability','1.0','computed'),('${draft}','x','1','computed');
  insert into public.orbit_research_jobs (kind,destination,idempotency_key) values ('discover','Goa','k1');`);

// --- reads
check("anonymous users can read published entities", (await asAnon("select id from public.orbit_entities")).rows.length === 1);
check("drafts are invisible to anonymous users", !(await asAnon("select id from public.orbit_entities")).rows.some((r) => r.id === draft));
check("authenticated users see the same published set", (await as("select id from public.orbit_entities")).rows.length === 1);
check("evidence of a draft is hidden", (await asAnon("select id from public.orbit_evidence")).rows.length === 1);
check("features of a draft are hidden", (await asAnon("select entity_id from public.orbit_features")).rows.length === 1);
check("research jobs are not readable by anon or users",
  (await asAnon("select id from public.orbit_research_jobs").catch(() => ({ rows: [] }))).rows.length === 0 &&
  (await as("select id from public.orbit_research_jobs").catch(() => ({ rows: [] }))).rows.length === 0);

// --- writes are service-role only
check("anon cannot insert entities", await fails(asAnon(`insert into public.orbit_entities (type,name,normalized_name,dedupe_key) values ('place','x','x','k')`)));
check("signed-in users cannot insert entities", await fails(as(`insert into public.orbit_entities (type,name,normalized_name,dedupe_key) values ('place','x','x','k2')`)));
check("signed-in users cannot update entities", (await as(`update public.orbit_entities set name='Hacked' where id='${pub}' returning id`).catch(() => ({ rows: [] }))).rows.length === 0);
check("signed-in users cannot delete entities", (await as(`delete from public.orbit_entities where id='${pub}' returning id`).catch(() => ({ rows: [] }))).rows.length === 0);
check("signed-in users cannot write evidence", await fails(as(`insert into public.orbit_evidence (entity_id,field,authority) values ('${pub}','f','ai')`)));
check("signed-in users cannot create research jobs", await fails(as(`insert into public.orbit_research_jobs (kind,destination,idempotency_key) values ('discover','x','k9')`)));
check("entity name is unchanged after the attempted writes", (await db.query(`select name from public.orbit_entities where id='${pub}'`)).rows[0].name === "Goa");

// --- integrity constraints (superuser, i.e. what the backend itself must satisfy)
check("coordinates must be a pair", await fails(db.query(`insert into public.orbit_entities (type,name,normalized_name,lat,dedupe_key) values ('place','x','x',10,'c1')`)));
check("latitude is range-checked", await fails(db.query(`insert into public.orbit_entities (type,name,normalized_name,lat,lon,dedupe_key) values ('place','x','x',95,10,'c2')`)));
check("unknown entity type is rejected", await fails(db.query(`insert into public.orbit_entities (type,name,normalized_name,dedupe_key) values ('spaceship','x','x','c3')`)));
check("duplicate dedupe_key is rejected", await fails(db.query(`insert into public.orbit_entities (type,name,normalized_name,dedupe_key) values ('destination','Goa again','goa','destination|goa|india|15.3,74.0')`)));
check("non-AI evidence must have a source URL", await fails(db.query(`insert into public.orbit_evidence (entity_id,field,authority) values ('${pub}','f','official')`)));
check("AI evidence needs no URL but is accepted as authority 'ai'", !(await fails(db.query(`insert into public.orbit_evidence (entity_id,field,authority) values ('${pub}','f2','ai')`))));
check("an entity cannot relate to itself", await fails(db.query(`insert into public.orbit_entity_relationships (from_id,to_id,relation) values ('${pub}','${pub}','near')`)));
check("duplicate idempotency key is rejected", await fails(db.query(`insert into public.orbit_research_jobs (kind,destination,idempotency_key) values ('refresh','Goa','k1')`)));
check("feature origin is restricted", await fails(db.query(`insert into public.orbit_features (entity_id,name,origin) values ('${pub}','y','guess')`)));

// --- versioning and cascade
await db.exec(`update public.orbit_entities set quality=0.9 where id='${pub}'`);
const v = (await db.query(`select version, updated_at >= created_at as ok from public.orbit_entities where id='${pub}'`)).rows[0];
check("updates bump the version and updated_at", v.version === 2 && v.ok);
await db.exec(`delete from public.orbit_entities where id='${draft}'`);
check("deleting an entity cascades to its evidence and features",
  (await db.query(`select count(*)::int n from public.orbit_evidence where entity_id='${draft}'`)).rows[0].n === 0 &&
  (await db.query(`select count(*)::int n from public.orbit_features where entity_id='${draft}'`)).rows[0].n === 0);

// --- isolation from user-private data
const fkToVoyage = (await db.query(`select count(*)::int n from information_schema.table_constraints tc
  join information_schema.constraint_column_usage ccu using (constraint_name, constraint_schema)
  where tc.constraint_type='FOREIGN KEY' and tc.table_name like 'orbit\\_%' and ccu.table_name in ('trips','profiles','saved_items')`)).rows[0].n;
const orbitFks = (await db.query(`select count(*)::int n from information_schema.table_constraints where constraint_type='FOREIGN KEY' and left(table_name,6)='orbit_'`)).rows[0].n;
check("the foreign-key query sees ORBIT's own keys (so the isolation check is not vacuous)", orbitFks >= 5);
check("no ORBIT table references user-private VOYAGE tables", fkToVoyage === 0);

// --- rollback
import { readFileSync as rf } from "node:fs";
const before = (await db.query(`select count(*)::int n from information_schema.tables where table_schema='public' and left(table_name,6)='orbit_'`)).rows[0].n;
check("six ORBIT tables exist before rollback", before === 6);
await db.exec(rf(new URL("file://" + process.argv[3]), "utf8"));
const left = (await db.query(`select count(*)::int n from information_schema.tables where table_schema='public' and table_name like 'orbit\\_%'`)).rows[0].n;
check("rollback removes every ORBIT table", left === 0);
check("rollback leaves VOYAGE tables intact", (await db.query(`select count(*)::int n from information_schema.tables where table_schema='public' and table_name='trips'`)).rows[0].n === 1);

process.exit(results.every(([, ok]) => ok) ? 0 : 2);
