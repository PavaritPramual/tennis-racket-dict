# Catalogue database design

**v0.2.0 design decision.** PostgreSQL 18 holds six core relations and seven supporting relations. Migration bookkeeping lives outside the public schema. The 3NF assessment depends on the business rules below.

## Evidence reviewed before migration

The private Percept-Seed.json (schema 1, checked 2026-12-30) contains seven source references, six variants and twelve colourway entries. Five variants have two codes. One variant has conflicting balance and pattern evidence, another has unknown stringing condition. Scheduled availability is month precision. These observations rule out using a single code as an edition key, assuming every value is unstrung or replacing a missing release date with a scheduled month. No fixture data or images are approved for import or publication.

The sample has one family and generation, no individual measurement series and no exchange-rate feed. It cannot prove global uniqueness. Family names and generation labels are curated within their parent. Resolve name collisions in staging. Repeated measurements use distinct item keys even if their values match. A source ID identifies a reviewed document version, including its capture context. Neither a URL nor a publisher uniquely identifies one.

## What counts as an edition?

An edition is a documented release of a variant. A newly issued model year or a distinct colourway, including a limited colour, gets its own stable `edition_id`. Continued sales into another year, a later regional launch or a price change alone leave the edition unchanged. Correcting a date or name keeps the same URL.

Use the earliest confirmed actual release year for that edition. Keep announcements, scheduled dates, local launches and reviews as distinct evidence. Leave an unverified year null. A price year or generation label cannot supply a missing release year.

ERD 02 supersedes the market model in Planning R4. Omit `edition_market`, `market_id`, country filters and public market arrays. Retain geographic context where the evidence supplies it. The current [pricing policy](./PRICING.md) supersedes the original-currency example in ERD 02.

## Candidate keys and functional dependencies

Each key below independently determines all remaining attributes of its row. The first key is the proposed primary key. Parenthesised columns form one composite key. Alternate keys require uniqueness and non-null components. Each child references its immediate parent by foreign key.

| Core relation | Candidate keys | Facts determined by a key |
| --- | --- | --- |
| `brand` | `brand_id` or `slug` | Canonical brand name and identity |
| `family` | `family_id` or `(brand_id, name)` | Brand and family name within that brand |
| `generation` | `generation_id` or `(family_id, label)` | Family and documented frame generation |
| `variant` | `variant_id` or `(generation_id, variant_key)` | Generation, model name and disambiguating key. Shared specifications live in claims linked to each supported edition |
| `edition` | `edition_id` | Variant, release year, colour, edition name, limited status and explicit `public_export` switch, default false |
| `launch_price` | `edition_id` (also a foreign key) | One selected manufacturer price claim and optional references to local launch date and historical rate claims |

Each brand, family, generation and variant can have zero or more children. Each edition can have zero or one selected price. Keep unclassified material in staging until the hierarchy is supported. Reserve historical family trees and generation lineage for future work.

| Supporting relation | Candidate keys | Facts determined by a key |
| --- | --- | --- |
| `source` | `source_id` | One document version, publisher, URL, version label, access date, rights assessment and credit |
| `import_batch` | `batch_id` or `(source_id, content_hash)` | One distinct input per source version, import time and status |
| `staging_row` | `row_id` or `(batch_id, locator)` | One source location, matching state and permitted raw material or a private reference |
| `claim` | `claim_id` or `(row_id, item_key, field)` | One assertion, raw value, source unit, applicable measurement or price context and any documented country |
| `edition_claim` | `(edition_id, claim_id)` | Applicability of a claim to one edition. Both columns are foreign keys |
| `review_event` | `event_id` | One review target, scope, decision, reviewer, timestamp and reason |
| `asset` | `asset_id` | Edition-specific image reference, source, permission and alternative text |

### Price selection

One source table can contain several amounts. A bare `row_id` cannot identify the right amount. Conversely, a single manufacturer statement may explicitly cover two colours. Copying that amount into both selections would introduce `price_claim_id → amount, currency, tax_basis` where the claim ID need not be unique in `launch_price`.

Store the original amount and currency once on the manufacturer price claim, with the evidence fields in [Pricing](./PRICING.md). Store a rate observation separately as a claim. Follow `claim → staging_row → import_batch → source` for each citation. Require each selected claim to be linked to the edition through the corresponding `edition_claim` pair. A USD selection needs no FX evidence. A foreign selection needs an actual launch date in the same country and a matching historical rate against USD on or before that date. Derive USD cents during export. Provider selection, the proposed seven-day window and rounding remain pipeline decisions.

Allow different local launch dates for two colours covered by a single statement. A price claim alone therefore does not determine a rate. Each price review records its evidence IDs. A trigger appends a pending decision whenever a selection changes, even when reverting to earlier evidence. Price decisions lock the selection and must match the evidence. Corrections to immutable evidence use new claims. Reject edits to review history and deletion of price selections. Record a rejection to withdraw an existing selection. Use restrictive foreign keys throughout to preserve referenced records.

## Measurements and reviews

- Assign a distinct `item_key` to each source item or observation, including repeated measurements in the same row. Preserve each source value and unit. Distinguish strung, unstrung and unknown conditions from statistic, method and sample. An average does not establish stringing condition.
- Use in² for head size, g for weight, mm from the butt for balance, kg·cm² for swingweight and separate counts for mains and crosses. Derive standard units from field definitions. Missing values stay null. Never infer a specification from a model name.
- Share a design value only when evidence covers each edition using it. Keep an isolated measurement attached to its evidence. A verified change to frame design or string pattern can distinguish variants. Different lab measurements alone cannot.
- Treat product codes as searchable claims. A single code can match multiple editions. Resolve aliases without dropping meaningful suffixes. Count distinct edition IDs.
- Review the edition, each claim link, the selected price and each asset independently. Use the composite foreign key for a claim-link review. An asset review can reference the asset alone. Preserve the evidence IDs for each price decision and invalidate the approval when the selection changes in the same transaction.
- Use the latest event per target and scope, ordered by review time then a monotonically assigned event ID. No decision means unapproved. Export requires edition approval and `public_export`, then applicable approvals and rights for individual values and assets. A conflict within the same measurement context remains **Under review** and cannot qualify for that filter. Keep differing conditions separate. Never average conflicting values to resolve them.

## Normalisation review before migration

1. **1NF.** Give repeated measurements, codes and review decisions separate rows. Keep original payloads as opaque provenance. Query structured facts through claims.
2. **2NF.** Test every composite key for minimality and partial dependencies. One claim can apply to two editions, so its value belongs to `claim`. The link contains only the pair. If item-level metadata depends on `(row_id, item_key)` alone, separate it before storing it across fields.
3. **3NF.** For each non-trivial dependency, require a superkey determinant or a dependent attribute that belongs to a candidate key. Keep brand names out of child rows, rate details out of selections and derived units out of observations. Check whether asset paths determine permissions or a publisher determines credit independently of the document version. Split reusable facts if those rules hold.

**Conclusion under these rules.** The listed determinants are candidate keys. Evidence context belongs to each assertion, permission to each asset use and credit to each source version. Rate observations are versioned source assertions. A date cannot determine an observation independently of its source, quote direction and quantity. Price year belongs to the price statement and local date belongs to a separate assertion. Asset reviews carry only the asset ID. Price reviews reference an immutable decision snapshot using the event ID. No remaining partial or transitive dependency on non-key facts is assumed. Recheck these assumptions when onboarding new sources.

## Database and pipeline boundaries

For intake, a curator assigns one stable `source.intake_key` per document version and capture context. It is unique when present. Legacy rows have no intake key and default to internal use. The source determines its usage classification independently of rights review. Freezing both identifiers prevents a retry from turning an internal source into a publication candidate. Keep the existing batch and claim keys. A content change creates another batch under the same source, never an in-place edit.

The [migration](../db/migrations/001_catalogue.sql) enforces linked evidence, numeric and currency constraints, identity keys and review history. A price row represents a selection for review. The `current_price_review` view exposes the latest decision. It does not grant publication rights. Store separate numeric measurements or pattern components as distinct claims and record the source unit when supplied. The ingestion layer must validate each raw field and its meaning.

In v0.3.0 curators verify source authenticity, rights and applicability through the [pipeline](./DATA_PIPELINE.md). Export checks current approvals, field selection, conflicting numeric values and US MSRP priority. FX stays private. The snapshot role reads only four projection views. Recheck approvals and evidence after editorial corrections. Do not export directly from base tables.

## Acceptance cases across milestones

| Scenario | Expected outcome |
| --- | --- |
| Import the same source version and content twice | One batch, no duplicate claims. A failed write rolls back the batch |
| Two colourways share a code and a supported design value | Two URLs, one shared claim and two links. Revoking one link leaves the other intact |
| A new model year appears alongside old stock | Add only the verified new release. Correcting its year preserves its ID |
| A weight has no stringing condition | It cannot match an unstrung weight filter |
| Select a second price for the same edition or evidence for another edition | Reject the duplicate selection or invalid link |
| A demo edition is approved internally but export is disabled | Zero public records for that edition |
