# Changelog

Version numbers follow the [project's Semantic Versioning policy](docs/IMPLEMENTATION_PLAN.md#versioning). Dates use YYYY-MM-DD.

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
