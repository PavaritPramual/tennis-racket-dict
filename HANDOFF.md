# Racket Index project checkpoint

## Resume in the same checkout

The agent checks [AGENTS.md](AGENTS.md), the latest request, `git status --short --branch`, `git log -5 --oneline --decorate` and both staged and unstaged changes. Continue interrupted work on its current branch. Protect untracked files and avoid concurrent writers. Use the current files and Git history if this note is stale. The owner does not need to copy a prompt between accounts.

## Last verified milestone

- Local release `v0.3.0` at `4a0d47f` covers the repository, PostgreSQL schema and [data pipeline](docs/DATA_PIPELINE.md). At release, type checking, eight unit tests, three isolated pipeline tests, rollback and restore checks passed.
- The last local [snapshot](src/lib/catalog/snapshot.ts) used schema version 1 with zero eligible editions. Check the ignored file `data/approved/catalogue.json` before relying on it. Keep synthetic preview data separate from approved data. [Pricing](docs/PRICING.md) allows direct manufacturer USD launch prices only.
- The Windows development setup uses Docker PostgreSQL on `127.0.0.1:5433`. A separate Windows service uses 5432. Verify the target before any database work. Credentials, the database volume, backups and generated exports stay outside Git.

## Next planned milestone

v0.4.0 Catalogue Frontend has not started. When requested, follow the [product plan](docs/PLAN.md) and [implementation plan](docs/IMPLEMENTATION_PLAN.md). Start with the empty state and an isolated synthetic preview. Verify shared product codes, stable edition URLs, List/Grid consistency and return navigation at 348 px, 390 px and desktop widths.

Local design references are in `C:\Users\User\Documents\Codex\2026-12-30\new-chat\outputs`. Consult `Club-Green.png`, `Racket-Wireframe-V2.2.pdf`, `Racket-Profile-A.pdf` and `Racket-Visual-Design.pdf` for layout only. Check publication rights separately.
