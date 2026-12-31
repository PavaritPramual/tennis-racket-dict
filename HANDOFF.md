# Racket Index project checkpoint

## Resume in the same checkout

The agent checks [AGENTS.md](AGENTS.md), the latest request, `git status --short --branch`, `git log -5 --oneline --decorate` and both staged and unstaged changes. Continue interrupted work on its current branch. Protect untracked files and avoid concurrent writers. Use the current files and Git history if this note is stale. The owner does not need to copy a prompt between accounts.

## Last verified milestone

- Local release `v0.4.0` adds the Club Green catalogue and static edition profiles to the v0.3.0 [data pipeline](docs/DATA_PIPELINE.md). TypeScript, Astro diagnostics, 11 unit tests, six Chrome tests and both builds passed. Mobile checks used 348 px and 390 px viewports in desktop Chrome. See [local commands](README.md#browse-locally).
- `npm run demo` uses 21 fictional editions on port 4322. Keep the working files under `.catalogue/` private. Only the verified `dist/` output from `npm run build` is a future deployment candidate.
- The last local [snapshot](src/lib/catalog/snapshot.ts) used schema version 1 with zero eligible editions. Check the ignored file `data/approved/catalogue.json` before relying on it. Keep synthetic preview data separate from approved data. [Pricing](docs/PRICING.md) allows direct manufacturer USD launch prices only.
- The Windows development setup uses Docker PostgreSQL on `127.0.0.1:5433`. A separate Windows service uses 5432. Verify the target before any database work. Credentials, the database volume, backups and generated exports stay outside Git.

## Next planned milestone

v0.5.0 Cloudflare Preview remains pending. Before an authorised preview, review the approved snapshot, image rights and static output with the owner. Verify real edition data when available. Follow the [implementation plan](docs/IMPLEMENTATION_PLAN.md). No push or deployment was made for v0.4.0.

Local design references are in `C:\Users\User\Documents\Codex\2026-12-30\new-chat\outputs`. Consult `Club-Green.png`, `Racket-Wireframe-V2.2.pdf`, `Racket-Profile-A.pdf` and `Racket-Visual-Design.pdf` for layout only. Check publication rights separately.
