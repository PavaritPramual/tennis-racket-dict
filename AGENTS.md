# Working agreements

Explain work to the project owner in Thai unless asked otherwise. Write repository documentation and UI copy in English. Read [the implementation plan](docs/IMPLEMENTATION_PLAN.md) and the relevant design document before changing scope. Check the working tree and preserve existing edits.

## Session handoff

At session start, read [HANDOFF.md](HANDOFF.md) and verify the current checkout, branch, commit and pending work before editing. For account switches, use one writer at a time. If interrupted, preserve the active branch, staged changes and unfinished files. Check the latest user instruction and actual files before resuming.

Resume directly from the local project and the latest available conversation. Do not require the owner to paste a handoff or run a command. Maintain the short checkpoint in HANDOFF.md with related changes at milestones or material decisions. Keep secrets and private data out of the note.

## Software Engineering Principles

- Prioritise correctness, readability and maintainability. Keep designs proportional to the problem (KISS).
- Build for current requirements (YAGNI). Introduce abstractions and design patterns when they solve a concrete problem.
- Apply SOLID where it improves the design. Prefer composition over inheritance when appropriate.
- Separate concerns. Keep related behaviour together and dependencies between modules small (high cohesion, low coupling).
- Give each business rule and piece of domain knowledge one authoritative definition (DRY).
- Explain meaningful architectural trade-offs. Refactor incrementally as complexity grows.
- Preserve existing contracts and verify changed behaviour and failure cases with tests.

## Ownership

Assign disjoint files before parallel work. Use additional agents only when requested. The lead resolves conflicts against the latest decisions and verifies the integrated result. Paths for later milestones describe future responsibilities.

| Owner | Foundation | Later work |
| --- | --- | --- |
| Product & UX | `docs/PLAN.md` | `src/components/catalog/`, `src/styles/`, `tests/e2e/` |
| Software Architecture | `docs/ARCHITECTURE.md` | `db/migrations/`, `scripts/`, `src/lib/`, `src/pages/data/`, `tests/unit/` |
| Tennis Domain & Data | `docs/DATABASE.md`, `docs/PRICING.md` | Evidence review and explicitly approved public data in `data/approved/` |
| Main Agent | Root files, `docs/IMPLEMENTATION_PLAN.md`, scripts, library code, tests and integration review | Configuration, `src/pages/index.astro`, `src/pages/rackets/`, `tests/integration/` and final checks |

## Git Flow and local commits

Follow the [branch workflow](README.md#git-flow). Check the current branch and working tree before editing. Start each independent change on a short-lived `feature/<topic>` branch from `develop`. Continue an existing task on its own branch. Reserve `main` for verified releases and hotfixes.

After completing and verifying each distinct piece of work, make a local Git commit using the configured Git identity. Review the staged diff first and include only changes for that task. Use a concise English Conventional Commit subject. Preserve unrelated edits and any existing staged work. Report the commit hash and verification results. Push only when the project owner explicitly requests it.

When the whole feature is ready and review requirements are satisfied, merge it into `develop` with `git merge --no-ff`. Verify the integrated result and leave `develop` checked out. Keep unfinished work on its task branch. Create release and hotfix branches only when the corresponding work begins.

## Review boundaries

- Keep the project in this repository. Ask before using credentials, destructive operations, paid services, pushing, publishing or deploying. Never copy an old `.env`. Keep secrets, raw evidence, backups and unapproved images outside Git and build inputs.
- Review candidate keys, functional dependencies and normalisation against real input structures before writing migrations. Keep the market table removed. Preserve edition identity when correcting metadata.
- Never fill a missing specification by inference. Keep measurement conditions and sources. A claim needs evidence of applicability to each edition. Rights and factual review are independent.
- Apply [the USD policy](docs/PRICING.md) over older examples. Use **Price unavailable** for insufficient evidence.
- Keep browsing accessible on mobile and desktop. Pair colour with text, shape or state. Preserve stable links and selection across views.

## Verification

Run `npm run check` after code changes. Update the lockfile with npm when dependencies change. Exercise the changed behaviour and a failure case. For Docker changes, check configuration, build and run the check image, and test database connectivity when authorised. Distinguish a configuration check, container SQL query and host connection in reports.

Review changed files and links, check Git exclusions, update the changelog for user-visible changes and report any untested steps. Keep migrations, data publication and deployment within the agreed milestone.
