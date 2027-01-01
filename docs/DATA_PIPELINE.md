# Data pipeline

The v0.5.0 tools discover names and collect candidate specifications on the host. The v0.3.0 intake workflow stores evidence in PostgreSQL after a separate import. Curators review claims, edition identity and rights before export. Neither workflow publishes a site or converts currencies.

## Quality reporting and incremental sync

Run these host commands from the repository root with a validated `private/local-review.json`. They work on local files without database credentials, AI services or a running site. The snapshot is only as current as the last authorised `data:local` export. Keep one writer at a time.

| Command | Result |
| --- | --- |
| `npm run data:quality` | Check the snapshot alone. Read the coverage table and `private/quality/report.json` for gaps by edition. |
| `npm run data:sync` | Check the archived sources offline, refresh collection, matching and quality, then save the latest successful comparison in `private/sync/report.json`. |
| `npm run data:sync -- --fetch-missing` | Allow downloads of missing pinned collector files under the [collector limits](#automated-collectors). Existing invalid files still fail validation. |
| `node --test tests/integration/collect.test.ts tests/integration/discovery.test.ts` | Exercise offline replay, incremental changes, corrupted inputs and recovery with fixtures and simulated downloads. |

For the first sync, use [discovery](#dataset-discovery) first if a name queue is wanted. The sync reads the CSV selected by the discovery report and checks its digest. It never selects a different dataset or refreshes the standalone discovery report. Run discovery again to change the selected CSV or refresh its own comparison. A missing discovery report after a previous sync with a CSV stops the run. For a new upstream version, review and update the pins before fetching. There is no background polling.

### Reading the reports

- **Quality** covers year, colour, head size, length, pattern, beam, stiffness and separate strung and unstrung weight, balance and swingweight. Each of the 13 fields is known, missing or under review. Unknown stringing conditions are flagged separately and cannot fill either condition. A verified range counts as known. `withoutSwingweight` counts editions with no reading under any condition. Missing fields guide research and do not imply an invalid edition. The private snapshot intentionally omits images and prices.
- **Review leads** list only missing fields with a corresponding candidate claim on a supported collector match. `possibleFields` counts distinct edition and field pairs across sources. Use `sourceKey` and `locator` to inspect the intake and the [matching report](#normalisation-and-edition-matching). Resolve conflicts, verify the exact edition, check original sources and review rights before accepting any claim. Discovery names alone never produce leads.
- **Changes** are relative to the previous successful sync. The first run establishes a baseline with `changes: null`. Inspect added, changed and removed editions by ID, source rows by feed and locator across revisions, and names by normalised brand and model. `changes.fields` shows before and after values for the tracked fields on retained editions. Source record digests cover the collected values even when a field does not affect matching. Removed entries are signals for review. Sync never deletes evidence, edits the catalogue, imports to PostgreSQL or publishes data.

### Replay and recovery

Every run validates the snapshot, notices, archived bytes and parsed batches. The [sync script](../scripts/sync.ts) regenerates derived intake files from validated originals. It reuses a comparison only when the catalogue, matching code, previous report digest and comparison input agree. It always takes source references from the current inputs. Catalogue or matcher changes trigger a full comparison because even a new alias can change an existing match. Damaged matching output is rebuilt. The console shows the work performed on this run. An unchanged run preserves the prior report and its last change list.

The collectors check each feed independently and report failures by feed and version. A failed feed prevents a partial collection becoming active. Successful downloads remain cached. Each report is replaced atomically, with the sync checkpoint written last. A later disk failure can leave earlier stage files ahead of the checkpoint. Resolve the error and rerun sync before using them. Restore a damaged checkpoint from a trusted local backup. Keep all reports and raw evidence private.

### Release verification

Run the offline integration tests above, then `npm run db:test` and `npm run data:test` with Docker. The [PostgreSQL suite](../tests/integration/pipeline.test.ts) uses synthetic data and disposable databases. It stages a generated intake twice, checks that names alone cannot create editions, distinguishes two releases, and compares private and approved snapshots before and after a rights change. A withdrawn measurement must disappear from the range and the next quality report must reflect the gap. Offline leads may still point to restricted sources because the snapshot does not carry the rights ledger. Check the original source status before acting.

For an existing private catalogue, verify the selected discovery input before replaying it. Run collection offline, validate each generated intake with `npm run data:validate -- <path>`, and run matching, quality and sync twice. Compare report contents, timestamps and snapshot digests. Run the [host checks and static builds](../README.md#browse-locally) separately and confirm that the approved site contains only eligible entries. These steps do not require the development database login.

## Normalisation and edition matching

After discovery and collection, run `npm run data:match` on the host. This offline command compares both queues against a validated `private/local-review.json`. It reconstructs the expected source records from pinned local files, checks both intake batches and the collection manifest, and reads the original discovery CSV when available. If the discovery input changes, refresh collection with `npm run data:collect -- --offline` first. The matcher never downloads, imports, approves, edits the snapshot or writes to PostgreSQL.

Read `private/matching/report.json`. Use `sourceKey` and `locator` together to find a collector record in the listed intake. Discovery entries retain CSV record numbers. The original labels, comparison keys, year hints, alternative IDs and reasons are kept separately. Check the input hashes before acting on a report. Failed validation leaves the previous report in place. An identical repeat leaves the file untouched.

| Status | Meaning |
| --- | --- |
| `supported` | One remaining candidate, matching year, at least two comparable specifications in agreement and no flagged uncertainty. Verify the exact finish, generation and primary evidence before linking. |
| `review` | One possible edition with insufficient evidence or unresolved context. A name-only row cannot achieve supported status. |
| `ambiguous` | Several viable editions remain. No ID is proposed. |
| `conflict` | All name candidates disagree on at least one checked field. Inspect the observed and expected values. Different model and release years can describe different timelines. |
| `unmatched` | No matching brand and model key. Research spelling and coverage before creating anything. |

The [matcher](../src/lib/catalog/matching.ts) normalises typography, selected brand spellings, repeated brand prefixes, Plus and +, pattern notation and explicit generation or version suffixes. It compares canonical names, verified aliases and appended known colour or edition labels. It keeps variant letters, pattern numbers, decimals and extension markers. A missing finish never breaks a tie. Generation and year hints from labels do not become catalogue facts. Product codes alone do not select a winner.

Exact comparisons use head size in in², length in inches, explicitly unstrung weight in grams and paired string counts. No swingweight or estimated tolerances determine identity. Review all proposals, including supported ones. Multiple observations for the same ID may share a measurement origin. Use the existing evidence review workflow for any subsequent decision.

## Automated collectors

Run `npm run data:collect` from the repository root on Node.js 24. The command downloads missing files from two reviewed repository revisions and checks their SHA-256 digests on every run. Use `npm run data:collect -- --offline` to require local copies. No database login or AI service is used. The command runs on demand. It does not follow a moving branch or schedule background work.

| Input | Scope and interpretation |
| --- | --- |
| [Stringbed catalogue](https://github.com/simplesessions/stringbed/blob/3f6854d87c1107ae5fe29baaddd797e84ea7a9ab/assets/catalog.json) by Charles Kihe, [MIT](https://github.com/simplesessions/stringbed/blob/3f6854d87c1107ae5fe29baaddd797e84ea7a9ab/LICENSE) | Read the stock model fields using the [spec schema](https://github.com/simplesessions/stringbed/blob/3f6854d87c1107ae5fe29baaddd797e84ea7a9ab/src/core/spec.ts). This is a model catalogue. Verify physical measurements against primary evidence. Ignore meshes, colours and generated assets. |
| [PJ Cup racket data](https://github.com/pj-cup/racket/blob/6476f090801661b810705d841f261587451afe3d/docs/data/rackets.js), [MIT](https://github.com/pj-cup/racket/blob/6476f090801661b810705d841f261587451afe3d/LICENSE) | Parse the array as JSON5 without executing the script. Convert unstrung balance from cm to mm. The file attributes strung swingweight and stiffness readings to Tennis Warehouse. Avoid counting a direct report from the same lab twice. Leave stiffness condition unknown. |

The [allowlist](../scripts/collect.ts) fixes the two repositories, file paths, revisions and expected digests for both data and notices. Review the notice, field definitions and origin of measurements before updating any pin. Each run requests at most one licence and one data file per feed, sequentially, with a 20 second timeout and 4 MiB cap per file. No redirects or automatic retries. The licence is checked first. An upstream licence does not automatically clear underlying measurements or images for publication.

The active manifest is `private/collection/report.json`. Each source has its own directory containing the original `LICENSE`, `source.txt` and a validated `intake-<hash>.json`. Use the manifest's `intake` path relative to `private/collection/` and join each candidate ID to its row locator. Inspect the original bytes to verify applicability. Model year is a hint only. Variable beam profiles remain in the report, separate from scalar claims. The active manifest changes only after both feeds succeed. A failed attempt can leave reusable files on disk. Correct any reported problem and rerun before relying on the report.

Run [discovery](#dataset-discovery) first to include name comparisons. The collector verifies the referenced CSV and matches each brand and model using the same name rules. Multiple source records can map to one name. Missing discovery input yields null comparison totals. The collector keeps all other records available for research. A candidate does not create an edition or establish a release date. No candidate reaches either site build through this command.

Check the offline workflow with `node --test tests/integration/collect.test.ts tests/integration/discovery.test.ts`. Before importing a generated batch, inspect the sources, resolve any licensing questions and follow the staging and review process below.

## Dataset discovery

The first part of v0.5.0 compares a two-column CSV with the most recent private review on disk. Run these commands on the host after installing dependencies. This stage works without Docker, credentials or an AI service.

| Command | Behaviour |
| --- | --- |
| `npm run data:discover` | Download the [pinned CSV](https://github.com/LukeBatten17/tennis-racquets-and-strings-dataset/blob/cf2ea005cb8fd99711ff5a4d75bf62209510068c/standard_datasets/racquets.csv) once, check its SHA-256 and reuse the local copy. Compare with `private/local-review.json`. |
| `npm run data:discover -- private/names.csv` | Read a local file with the same format offline. The original filename and content digest identify the input. |
| `npm run data:discover -- --without-catalogue` | Group names without a snapshot. All candidates are `uncompared`. This flag also works with a local CSV path. |
| `node --test tests/integration/discovery.test.ts` | Exercise offline imports, repeat runs, input changes and failure recovery in temporary directories. |

Use UTF-8 CSV up to 4 MiB with exactly the header `racquet_brands,racquet_models` and nonempty labels. A UTF-8 BOM, quoted commas and escaped quotes are supported. Empty lines are skipped. A malformed record stops the import. The [host script](../scripts/discover.ts) pins the source revision and digest together. Verify both against the upstream repository when updating the default dataset.

Successful runs maintain the source archive and the latest report in the private directory.

- `private/discovery/sources/<sha256>.csv` preserves the original bytes. Identical files share one copy.
- `private/discovery/report.json` is the latest generated comparison for **one** input. It includes the source, catalogue digest, counts and candidates with their source record numbers and possible edition IDs. Record 1 is the header. Count nonempty CSV records, including repeats. Save review decisions separately. Changing the input or comparison mode replaces this report after validation. Repeating identical inputs leaves it unchanged.

The [matcher](../src/lib/catalog/discovery.ts) compares brand and model names in lowercase after Unicode NFC normalisation, trimming and collapsing runs of whitespace. It retains punctuation, word boundaries, years and suffixes such as `+`. It checks models and aliases within the same brand. A group can point to zero (`unmatched`), one (`possible`) or multiple (`ambiguous`) edition IDs. Even a unique name match needs evidence of generation and finish. An unmatched name can be a spelling variation.

Prioritise unmatched groups for research and inspect ambiguous results against the original CSV. Obtain edition-specific evidence before using the intake workflow below. Discovery never creates editions, product codes, specifications, rights decisions or website entries. A missing or invalid comparison snapshot stops the normal command. Refresh it after approved local changes before repeating the comparison.

## Start here

Use Node 24.12+ in the 24.x line. Follow the [database setup](../README.md#start-a-local-postgresql-18-instance) first. The database commands expect the project's local Compose service, its matching ignored `.env`, and migrations 001–003. A clean database exports an empty array. Run these commands from the repository root.

| Command | Result |
| --- | --- |
| `npm run data:validate -- tests/fixtures/intake.json` | Offline shape and unit check, counts and normalised content hash. No database writes. |
| `npm run data:test` | Real PostgreSQL integration tests using synthetic evidence in disposable containers with random loopback ports. No project volume. |
| `npm run data:import -- ../private/source.json` | One staged batch or the existing batch ID on a repeat. |
| `npm run data:queue` | Local IDs, source keys, row locators, claim fields, linked editions and latest claim decisions. This output is private. |
| `npm run data:review -- ../private/review.json` | Apply a curator's instructions in one transaction. Returns newly created edition or asset IDs. |
| `npm run data:export` | Validate and replace `data/approved/catalogue.json` locally, including when the approved set is empty. |

The `../private/` paths are examples for authorised local inputs outside Git. Keep the inputs and review files for audit. Compare the queue against the exact source file and the cited document before making a decision. For large imports, take and verify a database backup first. The [fixture](../tests/fixtures/intake.json) is for tests only. Run the test suite to try it without inserting examples into the development catalogue.

## Intake contract

Start with the [Zod schema](../src/lib/catalog/input.ts). Extra fields fail validation. Use only material permitted for local storage. The pipeline retains validated rows in private staging, including their locators. It cannot infer a licence from a URL.

- Set `schemaVersion` to 1. A source has a curator-assigned lowercase hyphenated `key`, `usage` (`candidate` or `internal_demo`), `kind` (`manufacturer`, `rate_provider`, `other`), publisher, public HTTP(S) citation URL without login or query parameters, document version and optional credit. A candidate still needs explicit permission. Never reclassify demo material by changing its key.
- Reuse a key only for the same capture context. The importer compares source metadata and rejects changes under that key. The digest covers parsed rows sorted by locator, then item and field. Reordering rows or JSON keys cannot duplicate a batch. Changes to assertions create a new staged batch. Review old links explicitly when replacing evidence.
- Each row has a distinct `locator` and a nonempty `claims` array. Give each observation an `item` key. A field may occur once per item. Split repeated measurements into separate items. Omit missing facts. Unresolved rows can stay in staging without editions.
- `identity` contains a complete, curator-resolved hierarchy and colourway as in the fixture. Use null for an unknown release year or edition name. Never turn a scheduled launch into an observed release. Preserve suffixes, variant keys and meaningful edition names.
- `alias` and `product_code` hold text. Use integer `mains` and `crosses` on the same item. A partial pattern cannot be combined with another observation.
- Supply measurements as positive decimal strings with explicit `condition` of `strung`, `unstrung` or `unknown`. Optional statistic, method and sample describe the observation. Units are `head_size` in in², `weight` in g, `length` in in, `balance` from the butt and `beam` in mm, `swingweight` in kg·cm² and `stiffness` in RA. Convert to these units before intake only if supported by evidence.
- Only manufacturer sources may provide `launch_price`. Use a positive amount string, three-letter currency, two-letter country, price year, tax basis and price type. A `launch_date` needs a country and ISO date. A rate provider can record `fx_rate` with an ISO date, currency, quoteCurrency, quantity and amount. Foreign evidence is retained privately. See [Pricing](PRICING.md).

## Review workflow

Each review file is a strict object with a reviewer, reason and nonempty actions array. Use database IDs as quoted decimal strings. The numbers below illustrate the format. Substitute IDs from your own queue and apply only the actions justified by the evidence.

```json
{
  "reviewer": "Example curator",
  "reason": "Source and item matched to the original release notice",
  "actions": [
    {"type":"rights","sourceId":"12","status":"allowed"},
    {"type":"batch","batchId":"21","status":"accepted"},
    {"type":"row","rowId":"31","status":"matched"},
    {"type":"create","claimId":"41"}
  ]
}
```

1. Review source rights (`pending`, `allowed`, `restricted`), batch status (`staged`, `accepted`, `rejected`) and row match (`pending`, `matched`, `ambiguous`, `rejected`). Each gate is independent. These controls store current state. Retain reviewer files as their history.
2. Use `create` once on an identity claim for a genuinely new edition. The edition starts private with a pending identity link. For an existing edition use a `claim` decision on its ID. Shared claims need a separate link decision for every edition. Product code equality alone cannot establish identity.
3. Inspect the new ID. Approve the identity link, each supported claim and the edition independently. For instance, a subsequent file could contain the following decisions.

```json
{
  "reviewer": "Example curator",
  "reason": "Verified edition and applicability of each cited field",
  "actions": [
    {"type":"claim","editionId":"51","claimId":"41","decision":"approved"},
    {"type":"claim","editionId":"51","claimId":"42","decision":"approved"},
    {"type":"price","editionId":"51","claimId":"42","decision":"approved"},
    {"type":"edition","editionId":"51","decision":"approved","publicExport":true}
  ]
}
```

4. Use a `price` action only for a linked manufacturer USD launch claim. The price decision and claim approval must both be current. A conflicting top-tier price, missing rights or a lower-priority selection suppresses the amount. A foreign quote cannot be selected through this CLI.
5. To register an image, use an `image` action with `editionId`, `sourceId`, `path` such as `/images/rackets/example.webp` and `alt`. An `asset` action takes the returned `assetId`, `permission` and `decision`. Image permission and source rights must both be allowed. Only references are exported. The site build must verify the actual file separately.
6. Decisions are `pending`, `approved` or `rejected`. The latest event for an edition, claim link, selected price or asset wins. Revoke an edition with a rejection and `publicExport: false`. Repeat export after any change. A revoked claim for one edition leaves another edition's link intact.

## Local review

`npm run data:local` writes `private/local-review.json` from a read-only transaction on the development database. The [local query](../src/lib/catalog/local-review.ts) requires accepted batches, matched rows, candidate sources, current factual approvals and an exact identity match. It includes pending rights for private inspection. Restricted sources, internal examples, images and prices are excluded. This command leaves publication decisions and the approved snapshot untouched. Re-run it after changes and rebuild the local review with `npm run build:demo`. Do not upload private snapshots or preview directories.

Run `npm run data:coverage` on the host to count known, unknown and disputed fields in the private snapshot. It uses the same values as catalogue search, so only explicitly unstrung weights count. To compare an earlier snapshot from the same database, run `npm run data:coverage -- private/before.json` with your saved file. The report separates filled, lost and changed values for existing edition IDs. New entries only affect the current totals. Invalid snapshots and missing baseline IDs stop the comparison. The command does not connect to PostgreSQL.

For museum records, identify the specimen in the edition name and the measurement sample. A collection date or a match appearance is not evidence of a retail launch. Keep the release year empty without independent supporting evidence. Do not transfer a player's frame measurements to retail variants.

## Swingweight review and aggregation

The [aggregator](../src/lib/catalog/swingweight.ts) runs during both `data:local` and `data:export`, **after** the corresponding evidence and rights filters. No new migration is required. Preserve the existing approval process for every claim. An edition match or a second website does not establish an independent measurement.

Inspect `npm run data:queue` for the private observation details, including value, source URL, method, sample and statistic. Check identical editions, comparable measurement methods and the original lab or report. Keep strung and unstrung readings separate. Do not mix a frame sample with a republished average that includes it. Treat copied values as one origin, including a reseller repeating a lab result. Never infer independence from different URLs or different numbers.

For groups with verified independent origins, maintain the optional, ignored `private/swingweight-origins.json` on the curator's machine. Record one decision per edition ID and known stringing condition. The example below uses fictional data. URLs and numbers must match eligible claims exactly. Use the same origin entry for all copies of a report. Back up the private decisions with the other review files.

```json
[
  {
    "editionId": "90001",
    "condition": "strung",
    "reviewer": "Example curator",
    "reason": "Distinct labs tested stock frames under comparable conditions.",
    "reports": [
      {"origin":"lab-a-test-1","value":318,"urls":["https://example.invalid/a","https://example.invalid/copy"]},
      {"origin":"lab-b-test-2","value":320,"urls":["https://example.invalid/b"]},
      {"origin":"lab-c-test-3","value":325,"urls":["https://example.invalid/c"]}
    ]
  }
]
```

Re-export and rebuild after changing a decision. A private review cannot add missing values to the export. Each active origin contributes once, including distinct origins that agree on a value. Withdrawal of the last eligible citation for an origin removes it from the calculation. Conflicting readings at the same URL, missing attribution for differing values or a changed multi-source group require review. Without origin decisions, identical readings can still show a single reported value. Unknown stringing conditions never form a range.

One eligible value stays a scalar. Two independent reports show observed bounds. Three or more add the median of sorted values, averaging the middle pair for even counts. As an initial editorial check, a spread greater than 10% of the median sends the entire group to **Under review**. This heuristic does not define a manufacturing tolerance. Retain the original claims and inspect them before changing a decision. Never trim extremes automatically.

Snapshot v1 adds an optional `range` field only to verified swingweight measurements. It carries `min`, `max`, `reports` and `median` (null at two). The scalar `value` stays null for a range. The detail page cites eligible sources and explains the estimate. Older scalar snapshots remain readable. The public search index contains neither the aggregate nor the origin decisions.

## Output boundary

The CLI opens a repeatable-read, read-only transaction and switches to the no-login role `racket_snapshot_reader` for the four approved views in the `catalogue` schema. It uses the existing local admin login to establish the session. This role restriction applies to the export queries only. Do not give the site builder a database login. For a restore into a fresh cluster, provision the NOLOGIN role before restoring the dump's grants. Migration 003 creates it during normal initial setup on the project's dedicated cluster.

Only a matched, approved identity exactly corresponding to a public edition can reach the snapshot. Internal sources are excluded even after approval. Unresolved numeric conflicts for a field and stringing condition have null values and `under_review`. Keep differing conditions separate. The future search index must use only verified unstrung weights and exclude prices. The detail page can use a non-null USD price in integer cents or show **Price unavailable**. An empty snapshot is valid.

The exporter validates the public field list before replacing the file in the same directory. Failed validation preserves the previous file, which can be stale after a revocation. Stop downstream builds on failure. Generated snapshots, source files, local credentials and database backups stay outside commits.
