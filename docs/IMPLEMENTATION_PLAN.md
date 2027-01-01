# Implementation plan

## Versioning

Use [Semantic Versioning](https://semver.org/) as `MAJOR.MINOR.PATCH` in package metadata and `vMAJOR.MINOR.PATCH` for release labels. Keep the package, lockfile and changelog aligned. A local version does not imply a Git tag, push or public release.

During 0.x, increment the minor version for each milestone or incompatible contract change and document migration steps. Use patches for compatible fixes within a milestone. At 1.0.0 the supported public contracts are permanent edition URLs and the documented static index format. After 1.0.0 increment the major version for incompatible changes, the minor version for compatible features and the patch version for compatible corrections. Reset lower components to zero on a major or minor increment. Keep the index path version independent of the software version. Updating a factual record requires evidence review and a fresh snapshot, even when the software version stays the same.

## Delivery sequence

| Milestone | Deliverable | Verification before moving on |
| --- | --- | --- |
| v0.1.0 Repository Foundation | Local Git on `main`, ownership, plans, locked Node tooling, Dockerfile and PostgreSQL Compose definition | Install from the lockfile, type-check, run unit tests and the container image, check ignores and validate Compose. Record live SQL and host port checks separately. |
| v0.2.0 Database Schema & Migrations | Reviewed PostgreSQL 18 schema, constraints and migrations | Complete the design review below first. Apply to an empty development database, check repeat runs, constraints, failed writes and a backup restore in isolation. |
| v0.3.0 Data Pipeline | Source intake, Zod validation, staging, review history and an approved snapshot | Repeat an import without duplicates. Roll back a failed batch. Prove that internal-only data exports zero entries. Exercise revoked evidence, conflicting measurements and unavailable prices. |
| v0.4.0 Catalogue Frontend | Static Astro pages, JSON index and React catalogue controls | Compare approved IDs to pages and index. Test shared codes, URL stability, filters, List and Grid, keyboard navigation and return position at 348 px, 390 px and desktop widths. |
| v0.5.0 Data Pipeline v2 | Dataset discovery, automated collection, edition matching, measurement summaries and quality reports | Reproduce imports, review ambiguous identities, preserve independent evidence and verify that discovery alone cannot publish data. |
| v0.6.0 Cloudflare Preview | A reviewed static build on an authorised preview target | Inspect output for private data and image permissions before upload. With PostgreSQL offline, verify deep links, a missing URL, search and rollback to a known build. |
| v1.0.0 Public Release | Public English catalogue after explicit release approval | Review accuracy, coverage gaps, attribution, accessibility, mobile performance and the recovery procedure. Smoke-test the public build after approval and publication. |

## Schema review record

The v0.2.0 [design review](./DATABASE.md) records the source sample, assumptions and chosen representation. The [integration suite](../tests/integration/catalogue.sql) exercises the migration with private synthetic data. Confirm the following again when source structures or database targets change.

1. Review representative, permitted source structures against the [database proposal](./DATABASE.md). Challenge every candidate key and functional dependency with duplicate labels, shared product codes, repeated observations and the same claim applied to multiple editions.
2. Resolve the physical representation of price selection and rate evidence. Keep original amounts and currencies private. Confirm the proposed observation window, rounding and provider before implementing [historical conversions](./PRICING.md).
3. Record any necessary decompositions and the final 3NF reasoning. Specify uniqueness, foreign keys, review targets, deletion rules and transactional invariants. Check that a changed selection cannot inherit old approval.
4. Confirm the intended database, port and volume before applying SQL. Use a dedicated instance and a tested restore procedure for any existing data.

## Data pipeline delivery

The [pipeline guide](./DATA_PIPELINE.md) covers the local v0.3.0 commands and [integration tests](../tests/integration/pipeline.test.ts). Manufacturer prices must be quoted in USD. Exchange rates and foreign amounts remain private while provider approval is outstanding. v0.4.0 consumes the validated snapshot, including the empty state.

### Data Pipeline v2 work sequence

1. **Dataset Import & Racket Discovery**. Import a versioned list of brand and model names into a private queue. Keep source rows and compare names against a local review snapshot. No name match establishes an edition.
2. **Automated collectors**. Fetch permitted sources with explicit limits, capture versions and retain evidence for review.
3. **Normalisation and edition matching**. Resolve model aliases, generations, years, suffixes and colours. Require review for ambiguous cases.
4. **Statistical aggregation**. Separate stringing conditions and independent measurements. Report supported swingweight ranges and medians without inventing tolerances.
5. **Quality and incremental sync**. Track changes and missing facts, isolate failures and verify repeat runs before release.

These are work items within v0.5.0. Align package versions on the release branch once the milestone passes verification.

## First end-to-end scenario

The [browser suite](../tests/e2e/catalogue.test.ts) uses two fictional releases with code `RI-101` and distinct IDs, colours and years. Search for the code and filter to the later year. Expect one edition in either view. Check that returning from a profile restores the selection, scroll position and focus. Verify approved output separately and require zero records from that private fixture.

See [Product](./PLAN.md) for acceptance examples and [Architecture](./ARCHITECTURE.md) for the static build and publication boundary.
