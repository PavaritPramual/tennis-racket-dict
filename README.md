# Racket Index

An English-language tennis racket dictionary for identifying a release by model, year and colour, checking specifications against evidence and sharing a permanent edition link.

**Repository Foundation v0.1.0** provides local development checks, PostgreSQL configuration and the project plans. Data ingestion, search and the public site are later milestones. There is no storefront, account system or cart.

## Run the checks

From the repository root, use Node.js 24.12 or newer in the 24.x line and npm. TypeScript runs directly in Node. The separate type check catches errors that type stripping cannot detect.

```sh
npm ci --ignore-scripts
npm run check
```

This checks TypeScript and runs the Node test suite against temporary files. No database, network access during tests or local credentials are needed. The first install needs access to the npm registry.

To run the same checks in a Linux container with Docker Engine running, use the following commands. The image contains only the check tooling and its inputs.

```sh
docker build -t tennis-racket-dict:0.1.0 .
docker run --rm --network none tennis-racket-dict:0.1.0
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

## Project guide

| File | Purpose |
| --- | --- |
| [Product plan](docs/PLAN.md) | Club Green, List and Grid, filters and edition details |
| [Implementation plan](docs/IMPLEMENTATION_PLAN.md) | Milestones, versioning and verification |
| [Architecture](docs/ARCHITECTURE.md) | Local review, approved snapshot, Astro, React and static Cloudflare delivery |
| [Database design](docs/DATABASE.md) | Keys, dependencies, evidence and review constraints |
| [Pricing policy](docs/PRICING.md) | Manufacturer evidence, historical conversion and USD-only output |
| [Working agreements](AGENTS.md) | Ownership and review rules |
| [Changelog](CHANGELOG.md) | Version history |
