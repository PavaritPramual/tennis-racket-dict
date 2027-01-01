# Racket Dict

An English-language tennis racket dictionary for identifying a release by model, year and colour, checking specifications against evidence and sharing a permanent edition link.

Racket Dict builds a static English catalogue with Astro, React and an edition-level JSON index. There is no storefront, account system or cart. Browsing a completed build works without PostgreSQL.

## Browse locally

Use Node.js 24.12 or later in the 24.x line. Run `npm ci --ignore-scripts` on a fresh checkout. On the curator’s machine run `npm run demo` to open the [local catalogue](http://127.0.0.1:4322/). Try [head sizes up to 90 in²](http://127.0.0.1:4322/?headMax=90). The private snapshot is generated with `npm run data:local` after data review. A fresh clone contains no private records. The synthetic catalogue is isolated in browser tests.

| Input | Development | Build | Serve a completed build |
| --- | --- | --- | --- |
| Approved snapshot | `npm run dev` | `npm run build` → `dist/` | `npm run preview` on port 4321 |
| Local factual review | `npm run demo` | `npm run build:demo` → `.catalogue/preview/` | `npm run preview:demo` on port 4322 |

Stop the current server with Ctrl+C before switching preview modes. Use the npm scripts so the selected snapshot is validated and copied once at startup. Restart after exporting new data. Approved mode needs the ignored `data/approved/catalogue.json` from the [pipeline](docs/DATA_PIPELINE.md). It accepts an empty list and fails on missing or invalid input. Place rights-cleared files for approved image paths in `data/approved/images/rackets/`. Only referenced images are built. Keep all of `.catalogue/` private.

Run `npm run check`, `npm run check:site`, `npm run build:demo` and `npm run test:e2e` to check the frontend. Browser tests use local Chrome via Playwright. Set `BROWSER_CHANNEL` to `msedge` to use installed Edge instead. Run `npm run build` separately to validate approved output. No command publishes the site.

Try `npm run data:validate -- tests/fixtures/intake.json` after installing dependencies. With Docker running, `npm run data:test` exercises the full workflow in isolated databases. Follow the [pipeline guide](docs/DATA_PIPELINE.md) for source intake, review and export.

## Discover racket names

Run `npm run data:discover` to compare the pinned dataset with the current private catalogue. On a fresh checkout, use `npm run data:discover -- --without-catalogue` to collect names only. The [discovery guide](docs/DATA_PIPELINE.md#dataset-discovery) explains local CSV input and the generated `private/discovery/report.json`. These commands do not change PostgreSQL or the site.

## Collect racket specifications

Run `npm run data:collect` on the host to fetch and validate the two pinned specification datasets. Run discovery first for name comparisons. Inspect `private/collection/report.json` and the referenced candidate files. Use `npm run data:collect -- --offline` to repeat without network access. The [collector guide](docs/DATA_PIPELINE.md#automated-collectors) explains measurement conditions, attribution and review limits. No PostgreSQL writes or site changes occur during collection.

## Compare candidates with editions

With a private review snapshot and completed collection, run `npm run data:match`. The [matching guide](docs/DATA_PIPELINE.md#normalisation-and-edition-matching) explains the offline comparison and the review statuses in `private/matching/report.json`. Even a supported proposal requires review before linking evidence to an edition.

Run `npm run data:quality` to inspect missing and disputed specifications by edition. Use `npm run data:sync` to refresh the private reports offline, reuse unchanged comparisons and find candidate evidence for missing facts. See [quality reporting and incremental sync](docs/DATA_PIPELINE.md#quality-reporting-and-incremental-sync) for inputs, change tracking and recovery.

## Switching sessions

Continue in the same checkout with one active writer. The agent checks Git and [HANDOFF.md](HANDOFF.md) before editing. No special prompt or command is needed to switch accounts on the same computer.

## Git Flow

Keep two long-lived branches. `main` holds the last verified release and `develop` integrates work for the next milestone. Create other branches as needed.

| Branch | Start from | Merge into | Purpose |
| --- | --- | --- | --- |
| `feature/<topic>` | `develop` | `develop` | One feature, documentation change or routine fix |
| `release/<version>` | `develop` | `main`, then `develop` | Stabilise a milestone and align package metadata, lockfile and changelog |
| `hotfix/<version>` | `main` | `main`, then `develop` | Correct an urgent defect in the released version |

For example, start the input validation work for the [data pipeline](docs/IMPLEMENTATION_PLAN.md#delivery-sequence) from a clean working tree.

```sh
git status --short --branch
git switch -c feature/validate-import-rows develop
```

Commit each verified part locally on that branch. When the entire change is ready, review the diff, run the relevant checks and complete any required review before merging.

```sh
git diff --stat develop...HEAD
git switch develop
git merge --no-ff feature/validate-import-rows -m "merge: integrate import row validation"
git log --graph --oneline --decorate --all
```

Recheck the integrated result. For a release or hotfix, use a version such as `release/0.3.0` or `hotfix/0.2.1`. Merge the verified branch into `main` with `--no-ff`, then merge the same branch into `develop` so fixes reach the next milestone. If a release is already open, include the hotfix there as well. Tags such as `v0.3.0` identify release commits on `main`. Keep pushes and deployments separate from local merges.

## Run the checks

From the repository root, use Node.js 24.12 or newer in the 24.x line and npm. TypeScript runs directly in Node. The separate type check catches errors that type stripping cannot detect.

```sh
npm ci --ignore-scripts
npm run check
```

This checks TypeScript and runs the Node test suite against temporary files. No database, network access during tests or local credentials are needed. The first install needs access to the npm registry.

The Linux check image runs the pipeline, catalogue model and unit checks. Run the UI checks and static builds on the host.

```sh
docker build -t tennis-racket-dict:0.5.0 .
docker run --rm --network none tennis-racket-dict:0.5.0
```

## Start a local PostgreSQL 18 instance

This step needs Docker Compose and a free loopback port. Check the host first. On Windows, run `Get-NetTCPConnection -LocalPort 5432 -State Listen` in PowerShell. If a local PostgreSQL service is already listening, leave it running and select a free port for Docker.

| First setup | Command |
| --- | --- |
| Default host address `127.0.0.1:5432` | `npm run setup` |
| Alternative host address `127.0.0.1:5433` if free | `npm run setup -- --port 5433` |

Choose one command. Setup generates a random password in an ignored `.env` using [the template](.env.example). It never replaces an existing file. To change an existing host port, edit only `POSTGRES_PORT` there. Container port 5432 stays fixed. Shell environment variables take precedence over the file. Keep credentials private and avoid printing the resolved Compose configuration.

```sh
npm run db:config
npm run db:up
npm run db:status
npm run db:check
```

- `db:config` checks the Compose definition without printing it. An empty password fails validation.
- `db:up` starts the database and waits for readiness. `db:status` shows the actual port mapping and health.
- `db:check` connects over TCP inside the container and requires PostgreSQL major version 18. To verify host routing separately with a local PostgreSQL client, use `psql -X -h 127.0.0.1 -p 5432 -U racket_admin -d tennis_racket_dict -W -c "SELECT version()"`, substituting your chosen host port and local settings. Verify the port mapping first.

### Test and apply the schema

Run these commands from the repository root with Docker running. The first uses an isolated cluster and needs no local database credentials. The second applies changes to the running Compose service. Verify the port and target before running it.

```sh
npm run db:test
docker compose port db 5432
npm run db:migrate
```

- `db:test` checks transactional rollback, repeated migration, checksum drift, data constraints, price review and a backup restore using synthetic records. The test container has no network access or project volume.
- `db:migrate` targets only the Compose database `tennis_racket_dict`. It refuses an unmanaged, nonempty public schema. Before applying new SQL it writes a custom dump under `../backups/` outside Git and checks restoration in a separate cluster. This local tool buffers dumps up to 64 MiB. For larger datasets adopt a streaming backup procedure before migrating.
- Successful migrations record a checksum in `migration.applied`. Keep applied files unchanged and add a new numbered SQL file for each change. A failed migration transaction rolls back. For recovery after a committed change, restore the matching dump into a separate empty database, check it and confirm cutover before replacing any existing data.

### Connect from pgAdmin 4 on Windows

Keep the service running. Run `docker compose port db 5432` to find the published address. The example below uses `127.0.0.1:5433` alongside a Windows PostgreSQL service on 5432.

1. In Object Explorer, right-click **Servers** and choose [Register > Server](https://www.pgadmin.org/docs/pgadmin4/9.15/connecting.html).
2. Under **General**, enter `Tennis Racket Dictionary (Docker)` as the name. Leave existing servers unchanged.
3. Under **Connection**, fill in the following fields and click **Save**.

| Field | Value for this example |
| --- | --- |
| Host name/address | `127.0.0.1` |
| Port | `5433` or the host port reported above |
| Maintenance database | `tennis_racket_dict` |
| Username | `racket_admin` |
| Password | Copy just the value after `POSTGRES_PASSWORD=` in the local `.env`. Leave Save password off for temporary testing. |

Expand **Databases > tennis_racket_dict** and open [Query Tool](https://www.pgadmin.org/docs/pgadmin4/9.15/query_tool.html). Run the following read-only check.

```sql
SELECT current_database(), current_user, inet_server_port(), version();
```

Expect `tennis_racket_dict`, `racket_admin`, port `5432` inside Docker and PostgreSQL 18. The host connects through the published port. After migration refresh **Schemas > public > Tables** to see the 13 catalogue tables. A new database has no catalogue records.

When finished, `npm run db:down` stops the service and keeps its named volume. Run `npm run db:up` before reconnecting. The generated password remains valid until changed in PostgreSQL. Changing the file alone cannot reset an existing database password. Preserve the volume and its matching credentials.

## Project guide

| File | Purpose |
| --- | --- |
| [Product plan](docs/PLAN.md) | Club Green, List and Grid, filters and edition details |
| [Implementation plan](docs/IMPLEMENTATION_PLAN.md) | Milestones, versioning and verification |
| [Architecture](docs/ARCHITECTURE.md) | Local review, approved snapshot, Astro, React and static Cloudflare delivery |
| [Database design](docs/DATABASE.md) | Keys, dependencies, evidence and review constraints |
| [Data pipeline](docs/DATA_PIPELINE.md) | Input format, decisions, restrictions and local snapshot |
| [Pricing policy](docs/PRICING.md) | Manufacturer evidence, historical conversion and USD-only output |
| [Working agreements](AGENTS.md) | Ownership and review rules |
| [Changelog](CHANGELOG.md) | Version history |

The [catalogue](db/migrations/001_catalogue.sql), [intake](db/migrations/002_intake.sql) and [snapshot](db/migrations/003_snapshot.sql) migrations run through the [database script](scripts/database.ts). See the [schema tests](tests/integration/catalogue.sql) and [pipeline tests](tests/integration/pipeline.test.ts) for synthetic examples. The repository contains no approved racket data.
