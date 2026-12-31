import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const image = 'postgres:18-bookworm'
const root = new URL('../', import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), 'utf8').replaceAll('\r\n', '\n')
const migrations = readdirSync(new URL('db/migrations/', root)).filter(name => name.endsWith('.sql')).sort()

// All migration text is trusted, version-controlled SQL. Only the ledger is outside public.
export function migrateSql() {
  if (!migrations.length) throw new Error('No migrations found')
  const steps = migrations.map(name => {
    if (!/^\d{3}_[a-z0-9_]+\.sql$/.test(name)) throw new Error('Invalid migration name')
    const sql = read('db/migrations/' + name)
    const digest = createHash('sha256').update(sql).digest('hex')
    return `
DO $$ BEGIN
  IF EXISTS (SELECT FROM migration.applied WHERE filename = '${name}' AND checksum <> '${digest}') THEN
    RAISE EXCEPTION 'Applied migration changed: ${name}';
  END IF;
END $$;
SELECT NOT EXISTS (SELECT FROM migration.applied WHERE filename = '${name}') AS pending \\gset
\\if :pending
${sql}
INSERT INTO migration.applied(filename, checksum) VALUES ('${name}', '${digest}');
\\echo Applied ${name}
\\else
\\echo Already applied ${name}
\\endif`
  })
  return `
BEGIN;
SET LOCAL search_path = public;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('tennis-racket-dict migrations'));
  IF current_setting('server_version_num')::int / 10000 <> 18 THEN
    RAISE EXCEPTION 'PostgreSQL 18 required';
  END IF;
  IF to_regclass('migration.applied') IS NULL AND EXISTS (
    SELECT FROM pg_class WHERE relnamespace = 'public'::regnamespace
  ) THEN RAISE EXCEPTION 'Refusing to initialise a nonempty public schema'; END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS migration;
CREATE TABLE IF NOT EXISTS migration.applied (
  filename text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
);
${steps.join('\n')}
COMMIT;
`
}

function docker(args: string[], input?: string | Buffer) {
  return execFileSync('docker', args, {
    cwd: fileURLToPath(root), input, maxBuffer: 64 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'inherit'],
  })
}

// A disposable cluster with only a private Unix socket and no published ports.
function isolated(script: string, input: string | Buffer) {
  const start = `
    export PGDATA="$(mktemp -d)" PGDATABASE=postgres
    export PGHOST="$PGDATA"
    initdb --no-locale -E UTF8 -D "$PGDATA" --auth-local=trust --auth-host=reject >/dev/null
    pg_ctl -D "$PGDATA" -l "$PGDATA/log" -o "-k $PGDATA -c listen_addresses=''" -w start >/dev/null
    trap 'pg_ctl -D "$PGDATA" -m fast -w stop >/dev/null' EXIT
  `
  const result = docker(['run', '--rm', '-i', '--network', 'none', '--user', 'postgres',
    '--entrypoint', 'sh', image, '-ec', start + script], input)
  process.stdout.write(result)
}

function testDatabase() {
  const sql = migrateSql()
  const cases = read('tests/integration/catalogue.sql')
  isolated(`
    cat > /tmp/verify.sql
    export PGOPTIONS='-c plpgsql.check_asserts=on'
    run_sql() { psql -X -q -v ON_ERROR_STOP=1 -f "$1"; }
    sed '/^COMMIT;$/q' /tmp/verify.sql > /tmp/apply.sql
    sed 's|^COMMIT;$|SELECT 1 / 0; COMMIT;|' /tmp/apply.sql > /tmp/fail.sql
    if run_sql /tmp/fail.sql 2>/tmp/rollback.log; then exit 1; fi
    grep -q 'division by zero' /tmp/rollback.log
    test "$(psql -XAt -c "SELECT to_regclass('public.brand') IS NULL AND to_regclass('migration.applied') IS NULL")" = t
    echo 'Failed migration left no tables or history'
    run_sql /tmp/verify.sql
    sed -E 's/[a-f0-9]{64}/tampered/g' /tmp/apply.sql > /tmp/changed.sql
    if run_sql /tmp/changed.sql 2>/tmp/changed.log; then exit 1; fi
    grep -q 'Applied migration changed' /tmp/changed.log
    echo 'Checksum drift rejected'
    pg_dump -Fc -f /tmp/test.dump postgres
    createdb restored
    pg_restore --exit-on-error -d restored /tmp/test.dump
    test "$(psql -XAt -d restored -c 'SELECT count(*) FROM edition')" = 2
    test "$(psql -XAt -d restored -c 'SELECT count(*) FROM migration.applied')" = ${migrations.length}
    echo 'Restored catalogue and migration history'
  `, sql + sql + cases)
}

function development(command: string, input?: string) {
  return docker(['compose', 'exec', '-T', 'db', 'sh', '-ec',
    'export PGPASSWORD="$POSTGRES_PASSWORD" PGHOST=127.0.0.1 PGUSER="$POSTGRES_USER" PGDATABASE="$POSTGRES_DB"\n' +
    'test "$PGDATABASE" = tennis_racket_dict\n' + command], input)
}

function migrateDevelopment() {
  const sql = migrateSql()
  const port = docker(['compose', 'port', 'db', '5432']).toString().trim()
  if (!/^127\.0\.0\.1:\d+$/.test(port)) throw new Error('Expected a local Compose database')
  console.log('Target: tennis_racket_dict on', port)
  const psql = 'psql -X -w -qAt -v ON_ERROR_STOP=1'
  const state = development(psql, `
    SELECT CASE
      WHEN to_regclass('migration.applied') IS NOT NULL THEN 'managed'
      WHEN EXISTS (SELECT FROM pg_class WHERE relnamespace = 'public'::regnamespace) THEN 'occupied'
      ELSE 'empty' END;
  `).toString().trim()
  if (state === 'occupied') throw new Error('Unmanaged objects in public. Stopping.')
  if (state === 'managed') {
    const applied = development(psql, 'SELECT filename FROM migration.applied ORDER BY filename;')
      .toString().trim().split('\n')
    if (applied.some((name, i) => name !== migrations[i])) throw new Error('Unexpected migration history')
    if (applied.length === migrations.length) {
      process.stdout.write(development(psql, sql))
      return
    }
  } else if (state !== 'empty') throw new Error('Unexpected database state')

  const folder = new URL('../backups/', root)
  mkdirSync(folder, { recursive: true })
  const file = new URL('tennis-racket-dict-' + Date.now() + '.dump', folder)
  const archive = development('pg_dump -w -Fc')
  writeFileSync(file, archive, { flag: 'wx', mode: 0o600 })
  console.log('Backup:', fileURLToPath(file))
  // A single-database dump includes grants but excludes cluster-level roles.
  isolated('createuser --no-login racket_snapshot_reader && pg_restore --no-owner --exit-on-error -d postgres', readFileSync(file))
  console.log('Backup restored in isolated PostgreSQL 18')
  process.stdout.write(development(psql, sql))
}

if (import.meta.main) switch (process.argv[2]) {
  case 'test': testDatabase(); break
  case 'migrate': migrateDevelopment(); break
  default: throw new Error('Expected test or migrate')
}
