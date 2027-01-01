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
5. **[Quality and incremental sync](./DATA_PIPELINE.md#quality-reporting-and-incremental-sync)**. Verify gap and conflict reports, candidate evidence, additions, changes and removals. Replay unchanged files without rewriting reports. Check failure isolation and recovery before release.

These are work items within v0.5.0. Align package versions on the release branch once the milestone passes verification.

## Image Pipeline

Planned work after edition matching. The preview can proceed with the existing photo fallback. No image collection, outreach or publication is authorised by this plan.

1. **Discover references**. Prefer rights-cleared manufacturer photography, original contributions, licensed archives and Wikimedia Commons. Use permitted second-hand listings and collector references to research older frames. Record the source URL, item ID, capture date and visible features. Retain image bytes only when permitted. Keep private references separate from publishable assets.
2. **Identify the specimen**. Check generation, colourway, reissue year and variant against the exact edition. Compare both faces, throat markings, butt cap, grommets, bumper and string pattern. Flag custom paint, replacement parts, uncertain provenance and mismatched editions for review. Do not transfer a player's customisations to the retail model.
3. **Review rights and privacy**. Keep the photographer, credit, licence or written permission, scope for derivatives and evidence of consent per image. A marketplace listing or dataset licence alone does not clear a third-party photo. Check visible names, contact details and location metadata. Obtain consent for community submissions and use the existing source and asset review gates. Record withdrawal and rebuild without revoked assets.
4. **Prepare multiple views**. Produce transparent WebP thumbnails and detail views with consistent framing, accessible alt text and credits. For cleared, verified models, pilot rendering 5–10 frames before scaling up. Label renders **3D Illustration** and never present a generated view as photographic evidence. Keep **Photo unavailable** when no photo qualifies.
5. **Verify the build**. Test two colourways of the same model, a reference-only listing, an authorised contributor photo, a revoked image and a labelled render. Confirm that only approved derivatives for the correct edition appear in the public build, with required attribution. Check mobile and desktop layouts. Review storage dependencies before any migration.

## First end-to-end scenario

The [browser suite](../tests/e2e/catalogue.test.ts) uses two fictional releases with code `RI-101` and distinct IDs, colours and years. Search for the code and filter to the later year. Expect one edition in either view. Check that returning from a profile restores the selection, scroll position and focus. Verify approved output separately and require zero records from that private fixture.

See [Product](./PLAN.md) for acceptance examples and [Architecture](./ARCHITECTURE.md) for the static build and publication boundary.
