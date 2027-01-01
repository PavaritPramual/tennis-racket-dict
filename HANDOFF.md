# Racket Dict project checkpoint

## Resume in the same checkout

The agent checks [AGENTS.md](AGENTS.md), the latest request, `git status --short --branch`, `git log -5 --oneline --decorate` and both staged and unstaged changes. Continue interrupted work on its current branch. Protect untracked files and avoid concurrent writers. Use the current files and Git history if this note is stale. The owner does not need to copy a prompt between accounts.

## Last verified milestone

- Local release `v0.4.0` adds the Club Green catalogue and static edition profiles to the v0.3.0 [data pipeline](docs/DATA_PIPELINE.md). TypeScript, Astro diagnostics, 11 unit tests, six Chrome tests and both builds passed. Mobile checks used 348 px and 390 px viewports in desktop Chrome. See [local commands](README.md#browse-locally).
- After v0.4.0, development moved to Racket Dict with numeric ranges and a local review catalogue. The development database contains 131 entries across 14 brands, including 25 museum specimens. All 150 source records have pending rights. Public export is off for every edition.
- Run `npm run data:coverage` on the local snapshot. Relative to the original 43 entries, 56 gaps were filled across six fields without losing or changing any known values in those fields. All 131 entries have head size, 128 have length, 105 have a string pattern and 100 have explicit unstrung weight. Keep frame-specific evidence separate from retail specifications.
- Use `npm run demo` to build and serve the local review at 127.0.0.1:4322. Refresh its ignored snapshot with `npm run data:local` only when authorised. Keep `private/` and `.catalogue/` local. Browser tests use a separate fictional build. Only verified `dist/` from `npm run build` is a future deployment candidate.
- The expanded review built 133 pages. All 131 profile URLs responded locally. Combined labels preserve the original model without doubling its brand. Chrome showed 21 entries at or below 90 in². All 13 unit tests and seven fixture browser tests passed. The public build still has zero eligible editions. Some weights, colours and release dates need stronger evidence. Keep pending records private.
- The last local [snapshot](src/lib/catalog/snapshot.ts) used schema version 1 with zero eligible editions. Check the ignored file `data/approved/catalogue.json` before relying on it. Keep synthetic preview data separate from approved data. [Pricing](docs/PRICING.md) allows direct manufacturer USD launch prices only.
- The Windows development setup uses Docker PostgreSQL on `127.0.0.1:5433`. A separate Windows service uses 5432. Verify the target before any database work. Credentials, the database volume, backups and generated exports stay outside Git.

## Next planned milestone

The [Image Pipeline](docs/IMPLEMENTATION_PLAN.md#image-pipeline) is planned after edition matching. It covers private marketplace references, cleared photographs, community contributions, labelled renders and withdrawal checks. No image implementation or publication is included yet.

v0.5.0 Data Pipeline v2 is in progress. [Dataset Import & Racket Discovery](docs/DATA_PIPELINE.md#dataset-discovery) is complete. The pinned input has 1,309 records across 24 brands and 1,294 distinct normalised names. Comparing with the 131-entry snapshot returned 50 possible matches and 1,244 unmatched names. Repeating `npm run data:discover` offline left the private report unchanged. No edition or rights decisions were made.

[Automated collectors](docs/DATA_PIPELINE.md#automated-collectors) captured 476 source records and 2,629 candidate claims including 94 strung swingweights. Of these records, 114 overlapped 84 distinct discovery names. The private report is at `private/collection/report.json`. Both intake files passed validation and an offline repeat left the report unchanged. All 19 unit tests and five discovery and collector integration tests passed. The local and approved builds still contain 131 and zero editions respectively. No database import or publication took place.

[Normalisation and edition matching](docs/DATA_PIPELINE.md#normalisation-and-edition-matching) runs offline with `npm run data:match`. The private report at `private/matching/report.json` covers 476 records and 1,294 discovery names. There are 42 supported proposals for 35 existing editions, 19 records needing review, 29 conflicting and 386 unmatched. No proposal is an approval. All 23 unit tests and six offline integration tests passed. Builds still contain 131 local and zero approved editions.

[Swingweight aggregation](docs/DATA_PIPELINE.md#swingweight-review-and-aggregation) is implemented in both snapshot paths. The current private snapshot has 30 single values, including six with unknown stringing condition, and 101 editions without readings. No real edition qualifies for a range yet. Review independent measurement origins before combining reports. Browser fixtures exercise two and five reports. Disposable PostgreSQL tests cover rights changes and revocation. The development database was not changed.

[Quality reporting and incremental sync](docs/DATA_PIPELINE.md#quality-reporting-and-incremental-sync) completes the five planned v0.5.0 implementation steps. Run `npm run data:quality` for the 13-field audit and `npm run data:sync` for offline updates. The first local baseline contains 14 review leads for 20 distinct gaps across 13 editions. A repeat reused all 1,770 comparisons and preserved report bytes and modification times. All 29 unit tests and eight offline integration tests passed. Astro diagnostics were clean and builds verified 131 private and zero approved editions. Neither snapshot changed.

Next is v0.5.0 release verification under the [implementation plan](docs/IMPLEMENTATION_PLAN.md). Review the leads before any separate evidence import. Package metadata stays at the last release until release preparation. Cloudflare Preview is v0.6.0. Before an authorised preview, review the approved snapshot, image rights and static output with the owner.

Local design references are in `C:\Users\User\Documents\Codex\2026-12-30\new-chat\outputs`. Consult `Club-Green.png`, `Racket-Wireframe-V2.2.pdf`, `Racket-Profile-A.pdf` and `Racket-Visual-Design.pdf` for layout only. Check publication rights separately.
