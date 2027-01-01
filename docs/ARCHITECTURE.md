# Architecture

The catalogue is a static site. PostgreSQL keeps the working records and evidence on the developer's machine. Once a build is published, readers can browse it while that machine is offline. A correction will reach readers only after a new export, build and publication.

## Repository foundation (v0.1.0)

Node.js 24 runs the local tooling. TypeScript describes the contracts and Zod checks values at runtime. The [Dockerfile](../Dockerfile) packages the foundation checks. [Compose](../compose.yaml) defines a separate PostgreSQL 18 development service. See the [README](../README.md) for commands.

The database defaults to `127.0.0.1:5432`. The named volume mounts at `/var/lib/postgresql` because the [official PostgreSQL 18 image](https://github.com/docker-library/docs/blob/master/postgres/README.md#pgdata) stores its cluster under `18/docker` within that directory. Initialisation settings apply to an empty volume. Changing a password in a local environment file will leave an existing database role unchanged.

Keep three checks distinct. A valid Compose configuration proves the definition parses. [pg_isready](https://www.postgresql.org/docs/18/app-pg-isready.html) reports whether the server accepts connections. A SQL query verifies the selected database, user and server version from the client that ran it. A query inside the container leaves the host port untested.

## Database schema (v0.2.0)

The [migration runner](../scripts/database.ts) feeds versioned SQL to the PostgreSQL client in the Compose service. An advisory transaction lock serialises schema changes. The isolated integration test uses an ephemeral PostgreSQL 18 server with a private Unix socket. See the [database design](./DATABASE.md) for evidence boundaries.

## Data flow

The local [data pipeline](./DATA_PIPELINE.md) and frontend are implemented. Cloudflare preview and publication remain future stages in the [implementation plan](./IMPLEMENTATION_PLAN.md).

| Stage | Runs where | Output and controls |
| --- | --- | --- |
| Model (v0.2.0) | Local PostgreSQL | Check candidate keys, functional dependencies and 3NF against real source structures before writing migrations. Keep a permanent ID per edition. See the [database design](./DATABASE.md). |
| Import and review (v0.3.0) | Local Node.js and PostgreSQL | Validate input shapes and units, identify repeat batches by source and content hash, and write each batch in one transaction. Roll back on write failure. Preserve ambiguous matches for review. |
| Export (v0.3.0) | Local read-only database client | Read approved records in one consistent snapshot. Require explicit edition approval and public export permission. Check evidence, attribution and image rights separately. Validate an explicit list of public fields. |
| Build (v0.4.0) | Local Astro build | Use [Astro prerendering](https://docs.astro.build/en/guides/on-demand-rendering/) to generate the alphabetical catalogue, edition HTML and search JSON from the same snapshot. Supply only public inputs so the build can run without database credentials. |
| Discover (v0.5.0 Data Pipeline v2) | Local Node.js | Compare source names with a private snapshot. Keep possible matches outside evidence intake and both site builds. A curator still needs edition-specific evidence for import and review. |
| Serve (v0.6.0 preview, v1.0.0 public) | Cloudflare and the browser | Publish only the verified static output after approval. React reads the JSON in the browser for search, filters and List/Grid switching. No request needs a database connection or a live currency feed. |

## Static build

[The runner](../scripts/site.ts) validates one schema v1 snapshot for the entire build. The default mode reads the approved export. Local review uses the separate [private snapshot](DATA_PIPELINE.md#local-review). Browser tests build isolated fictional fixtures in `.catalogue/fixture-site/`. No public directory is copied. The image endpoint emits only referenced assets. [Output checks](../scripts/verify-site.ts) compare the full projected index, expected paths and internal HTML references and scan for selected private and fixture markers before rotating the output. The staging directory holds the previous build until the next attempt. These checks complement a manual rights and privacy review.

Astro renders an alphabetical list of links as an HTML fallback. React loads the versioned index once, with all searches and filters applied in the browser. The URL carries the query, repeated filter parameters, order, view, selected ID and sidebar state. Per-tab storage records scroll position and focus for return navigation. Edition links remain independent of search state.

## Public output contract

- Each exported edition produces one `/rackets/{editionId}/` page and one entry in `/data/v1/rackets.json`. Names, release years and product codes may change or overlap. Use the permanent ID for links, deduplication and navigation.
- Apply the [catalogue rules](./PLAN.md) to both views. The index is an array of [projected editions](../src/lib/catalog/search.ts) carrying only search and display fields. Numeric values remain nullable in the snapshot. Index labels include units or the explicit states **Unknown** and **Under review**. Only verified unstrung weights qualify for the weight filter.
- The edition replaces the country-specific rows proposed in Planning R4. Keep market context with evidence and pricing. Omit country filters and market arrays from the index.
- Only detail pages show prices. The [USD policy](./PRICING.md) supersedes ERD 02's original-currency display. Prefer official US launch MSRP. Accept direct manufacturer USD quotes only. Keep foreign amounts and rates private until a conversion provider and policy are approved. Show **Price unavailable** when evidence is insufficient.

## Release checks and recovery

1. Test duplicate imports and a failing row midway through a batch. Verify the first adds no duplicate claims and the second leaves no partial writes.
2. Export an internal-only fixture and expect zero public editions. Reject a build that contains private rows, credentials, unapproved assets or unexpected fields. Inspect generated HTML, JSON, JavaScript and copied files.
3. Compare the snapshot's ID set with both the index and the generated pages. Fail on duplicate IDs, missing pages, obsolete pages or broken links. Open the static output with PostgreSQL offline and exercise a search and a detail link.
4. Keep the last verified build available if validation fails. Before schema changes or large imports, save a [custom-format database backup](https://www.postgresql.org/docs/18/backup-dump.html) outside the repository and test restoration with `pg_restore` in a separate database. Static files cannot recover private evidence or review history.
