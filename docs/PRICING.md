# Launch price policy

Show one USD launch price on the edition detail page when supported. Otherwise show **Price unavailable**. An unavailable price never blocks an otherwise approved edition. Keep original amounts and currencies in the private database. The USD requirement supersedes the original-currency display in ERD 02.

## Choosing evidence

1. Require a manufacturer launch document that covers the exact model, release, colourway and special edition. A product code alone can match multiple editions. Exclude retail listings, discounts, subsequent price changes and prices borrowed from other releases.
2. Prefer the official US launch MSRP in USD. Use **US launch MSRP** only when the manufacturer identifies it as a suggested retail price. No exchange rate is required.
3. Otherwise consider a documented manufacturer launch price for that edition. Prefer evidence from the original launch market when comparing fallback candidates. A direct USD quote uses **Launch price**. A non-USD quote requires a verifiable historical conversion. Label the result **Launch price (converted to USD)**, identify it as an estimate and show the rate date.
4. If equally preferred evidence conflicts, hold the price for review. When evidence, permission or a required rate is missing, return a null price. Never substitute zero, today's rate or the newest available listing.

## Internal record

Keep the original positive decimal amount, currency, country, tax basis (included, excluded or unknown), price year, price type and manufacturer citation with its document version and locator. Record evidence of the local launch date separately where available. Preserve the tax basis without attempting tax adjustments. A local price date does not change the edition's release year.

For conversion retain the rate provider, source version and locator, observation date, base and quote currencies, quoted quantity and original positive rate. In a rate claim, `quantity` units of `currency` equal `amount` units of `quote_currency`. Changing any selected evidence requires a fresh price review. See the [claim and selection model](./DATABASE.md).

## Proposed conversion rule

The previous foundation draft proposed the following date window and rounding rule. Confirm both against the selected rate source before implementing the pipeline. No provider has been selected.

- Use the actual launch day in the price's market. A month, year, announcement or scheduled release alone cannot establish that day.
- Use the observation for that day. If the provider published no observation that day, take its most recent earlier observation within seven calendar days. A failed lookup does not prove an observation was absent. Reject future dates and older rates.
- Express the rate as USD per one source currency unit. For a quote of USD per 100 source units divide by 100. For source units per USD divide the original amount by that quote. Preserve precision through division and multiplication. Use decimal or exact rational arithmetic and round once, half up, to integer USD cents.

`USD cents = round_half_up(original amount × USD per source unit × 100)`

## Public output

The detail page may use approved integer USD cents formatted as `USD 123.45`, the applicable label, tax basis, observation date for conversions and permitted citations. Keep prices out of the catalogue search index. Exclude original foreign amounts, raw quotes, private source records and review history from public HTML and JSON.

## Planned acceptance cases

Synthetic examples describe policy decisions. They do not represent racket prices or live exchange rates.

| Input | Expected result |
| --- | --- |
| Official US launch MSRP of USD 199.00 and an eligible foreign price | USD 199.00 without conversion |
| Two conflicting official US launch MSRPs with no resolution | Price unavailable |
| 100 source units at 1.23445 USD per unit | USD 123.45 after one rounding step |
| 100 source units at 4 source units per USD | USD 25.00 |
| No launch-day observation, latest previous observation seven days earlier | Use that rate and disclose its date |
| Only an eight-day-old rate, a future rate or an unknown local launch day for a foreign price | Price unavailable |
| Two colours share a product code and evidence covers only one | Only the documented colour qualifies |
| A later manufacturer price adjustment appears | Keep the verified launch price |
