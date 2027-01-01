# Racket Dict project checkpoint

## Resume in the same checkout

The agent checks [AGENTS.md](AGENTS.md), the latest request, `git status --short --branch`, `git log -5 --oneline --decorate` and both staged and unstaged changes. Continue interrupted work on its current branch. Protect untracked files and avoid concurrent writers. Use the current files and Git history if this note is stale. The owner does not need to copy a prompt between accounts.

## Last verified milestone

Local release `v0.5.0` covers all five [Data Pipeline v2 steps](docs/IMPLEMENTATION_PLAN.md#data-pipeline-v2-work-sequence). The catalogue is Racket Dict. Run the [release checks](docs/DATA_PIPELINE.md#release-verification) before relying on a later checkout.

- Node 24 passed type checking, 29 unit tests, eight offline integration tests, four disposable PostgreSQL 18 tests and eight Chrome tests with desktop and mobile viewport sizes. Astro diagnostics were clean. The Linux check image installed from the lockfile and passed its type and unit checks. Rollback, repeat migration, checksum drift and backup restoration passed in isolation.
- [Discovery](docs/DATA_PIPELINE.md#dataset-discovery) grouped 1,309 rows into 1,294 names. [Collection](docs/DATA_PIPELINE.md#automated-collectors) supplied 476 records and 2,629 claims including 94 strung swingweights. Replaying both archived intakes in a disposable database created no duplicates, editions or review events. Both snapshot paths stayed empty there. The development database was not used.
- [Matching](docs/DATA_PIPELINE.md#normalisation-and-edition-matching) found 42 supported proposals for 35 editions, 19 records needing review, 29 conflicts and 386 unmatched records. [Quality and sync](docs/DATA_PIPELINE.md#quality-reporting-and-incremental-sync) found 14 leads for 20 distinct gaps across 13 editions. Replay reused all 1,770 comparisons and preserved the reports, intakes and snapshots. Check identity, original measurements and rights before acting on a lead.
- The private review covers 131 editions across 14 brands. All have head size, 128 have length, 105 have string pattern and 100 have explicit unstrung weight. Of 30 single swingweights, six have unknown stringing conditions. No real edition qualifies for a [range](docs/DATA_PIPELINE.md#swingweight-review-and-aggregation) yet. The new cross-stage test verifies independent reports and withdrawal with fictional evidence.
- Use `npm run demo` for the private site at 127.0.0.1:4322. The local build verified 131 editions and the approved build verified zero. Keep `private/`, `.catalogue/` and ignored exports out of Git. Only verified `dist/` is a future deployment candidate. Follow the [USD policy](docs/PRICING.md).
- The development setup uses Docker PostgreSQL at 127.0.0.1:5433. Another service uses 5432. Verify the target and authorisation before database access. Keep credentials, volumes and backups private.

## Next planned milestone

Cloudflare Preview is v0.6.0. Review the approved snapshot, image rights and static output with the owner before any upload. The [Image Pipeline](docs/IMPLEMENTATION_PLAN.md#image-pipeline) remains planned. No images were collected. Keep Git local until the owner requests a push with the intended account.

Local design references are in `C:\Users\User\Documents\Codex\2026-12-30\new-chat\outputs`. Consult `Club-Green.png`, `Racket-Wireframe-V2.2.pdf`, `Racket-Profile-A.pdf` and `Racket-Visual-Design.pdf` for layout only. Check publication rights separately.
