# Changelog

Version numbers follow the [project's Semantic Versioning policy](docs/IMPLEMENTATION_PLAN.md#versioning). Dates use YYYY-MM-DD.

## Unreleased

## 0.5.0 - 2027-01-01

### Data Pipeline v2

- Added private quality reports for 13 catalogue fields and incremental sync with review leads, change tracking, per-feed failure reporting and reuse of unchanged comparisons.
- Added a PostgreSQL integration test covering discovery, generated candidate intake, explicit review, snapshot eligibility and withdrawal of evidence.
- Edition profiles show reported swingweights, observed ranges, independent report counts and medians by stringing condition. Source copies count once after origin review. Existing single values remain readable.
- Added offline edition matching for collected specifications and discovered names. The private report explains conflicting values and keeps unresolved editions separate.
- Planned the Image Pipeline for private references, cleared photos, credited contributions and labelled 3D illustrations.
- Added on-demand specification collection from pinned Stringbed and PJ Cup data, private evidence archives, offline replay and discovery name comparisons.
- Started Data Pipeline v2 with private CSV discovery, repeatable source downloads and model or alias comparisons against the local catalogue. Moved Cloudflare Preview to v0.6.0.

### Catalogue

- Renamed the site to Racket Dict. Added family and length filters, numeric ranges, expandable exact values and compact layouts for entries without photos.
- Avoid repeating the brand in combined labels when it is part of the documented model name.
- Expanded the local review from 43 to 131 entries across 14 brands, including 25 museum specimens. Added a coverage report for tracking gaps as the catalogue grows.
- Replaced the fictional local demo with a private catalogue of documented rackets. Browser tests build separate fixtures. The public build still requires publication approval.

### Compatibility

- Keep migrations 001–003 and the v1 search index. Existing scalar snapshots still work. Readers of the optional swingweight range must handle a null scalar value. Review source rights before exporting any new facts.

## 0.4.0 - 2027-01-01

### Catalogue Frontend

- Added the Club Green List and Grid with search, specification filters, sorting, responsive previews and keyboard navigation.
- Added static Profile A pages with permanent edition links, conditions, citations, other releases and manufacturer USD launch prices.
- Added the versioned JSON index, a static 404 page and empty, missing evidence and network error states.
- Added an isolated synthetic preview, output checks and browser tests. Reuse the v0.3.0 snapshot format without a database migration.

## 0.3.0 - 2026-12-31

### Data Pipeline

- Added a strict JSON intake format, transactional imports, duplicate detection and an evidence review queue.
- Added independent edition, claim, price and image decisions. Only approved, rights-cleared candidate evidence reaches the snapshot.
- Added a read-only export with measurement conflict handling and direct manufacturer USD prices. Historical conversions stay disabled.
- Added migrations 002 and 003. Run `npm run db:migrate` on the dedicated Compose cluster before using the pipeline. The snapshot role is local to that cluster.
- Added isolated PostgreSQL tests for rollback, review history, revocations, internal fixtures and public output.

## 0.2.0 - 2026-12-31

### Database Schema & Migrations

- Added PostgreSQL 18 tables for edition identity, source evidence, assets, original launch amounts, historical rates and review history. Changing a price selection starts a fresh review.
- Added transactional SQL migrations with checksums, local backups and a restore check before applying changes.
- Added an isolated integration suite covering constraint failures, rollback, repeat execution and restoration.
- Recorded the source sample review, 3NF assumptions and project engineering principles.

## 0.1.0 - 2026-12-31

### Repository Foundation

- Established the local repository, ownership rules and roadmap for Racket Index.
- Added Node.js 24, TypeScript, Zod, a locked npm install and tests for safe local configuration.
- Added a Docker check image and a loopback-only PostgreSQL 18 Compose service with a persistent volume, readiness probe and SQL version check.
- Documented edition identity, Club Green browsing, evidence review, the proposed relational model and USD-only launch prices.

This entry records the local foundation. Catalogue migrations, data imports, website builds and publication are outside this version.
