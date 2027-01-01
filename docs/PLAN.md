# Racket Dict product plan

Racket Dict is an English-language tennis racket reference. A player can look up a frame by name or code, distinguish releases by year and colour, check the evidence for a specification and share a link to the exact edition.

**v0.5.0 adds private collection, review leads and measurement summaries to the local catalogue.** See the [implementation plan](./IMPLEMENTATION_PLAN.md) for milestones and checks.

## Find an edition

Open directly on the alphabetical catalogue, sorted by brand and then model. Start in **List** for scanning aligned specifications. Offer **Grid** for recognising paintwork. Keep the result count, order, filters and selected edition consistent between views.

- Search by brand, family, model, verified alias or product code. Preserve meaningful model suffixes and distinguish variants by string pattern. One code may match several editions.
- Filter by brand, family, release year, head size (in²), length (in), unstrung weight (g) and string pattern (mains × crosses). Count each edition once. Show active filters and offer **Clear filters** even when no results match.
- Offer inclusive minimum and maximum bounds for numeric filters. Either bound may be blank. Use exact values from the current snapshot as alternatives. Changing a range clears exact choices for that field and vice versa. An unknown observation cannot pass an active numeric filter. Never treat a specimen date as the release year.
- On wide screens, update results immediately from the sidebar. When space is tight, use a filter panel with a live count. **Show results** applies the draft and **Cancel** leaves the catalogue unchanged.
- Preview a selected row beside the list on desktop or expand it inline on mobile. Mark the selection in Grid as well. Keep it while it matches the applied filters and clear it when it no longer matches. **View details** opens the edition page.

## Read and share an edition

The planned [Image Pipeline](./IMPLEMENTATION_PLAN.md#image-pipeline) supports multiple views per edition. Keep photographs and labelled illustrations distinguishable. A listing used for identification can remain private even when the edition is public.

Give every verified release a stable `/rackets/{editionId}/` URL. A documented reissue in a later year or a limited colourway gets a separate entry even when specifications match. Retail carryover and delayed regional availability leave the count unchanged. Use the earliest confirmed year of actual release. Show **Unknown** if the year is unverified. Corrections to a name or year preserve the URL.

Use the Profile A layout with a named colourway, year, model, edition image and key specifications first. Follow with measurements, conditions and source links. **Other releases** links to separate profiles of the same variant. **Back to results** restores the original search, filters, sort order, view, selection, scroll position and keyboard focus.

| Evidence | Public presentation |
| --- | --- |
| Weight with a known stringing condition | Label **Strung weight** and **Unstrung weight** separately. Only describe a value as an average when the source does. |
| Swingweight | Show the reported value or the observed range in kg·cm² by stringing condition. Show the number of independent reports for a range and the median from three reports onward. Explain that individual frames can vary. |
| Missing or conflicting specification | Show **Unknown** or **Under review**, respectively. Exclude the unresolved value from the affected filter. |
| No rights-cleared photo of that edition | Show **Photo unavailable**. Keep the colour name visible. |
| Manufacturer launch price | Display direct USD quotes only on the detail page. Prefer official US launch MSRP per the [pricing policy](./PRICING.md). |
| Insufficient price evidence | Show **Price unavailable**. The edition can still be listed. |

## Club Green

Use a dark green header, off-white canvas (`#FCFDFB`), dark text (`#132E28`), green actions (`#006044`) and pale selected rows (`#DEF0E6`). Pair selection colour with a check mark and accessible state. Place a name beside each colour swatch. Use spacing and aligned columns instead of decorative middle dots.

Start with 16 px body text and 44 px touch targets. Use Segoe UI for names and Consolas for numeric specifications, with system fallbacks. Wrap long names and let the mobile grid collapse to one column. Keep focus visible and all controls usable by keyboard.

## Catalogue acceptance checks

Use synthetic editions for these checks. The design studies are layout references. Their illustrations, photos and sample values have no publication approval.

| Scenario | Expected result |
| --- | --- |
| Search a shared code for two releases in different years, then filter to the later year | Two distinct links initially, then just the later edition in both views. |
| Add a limited colourway in that same year and a second source for the regular edition | Two results for that year. The extra source adds no entry. |
| Filter by unstrung weight with only strung or unspecified measurements available | Neither measurement qualifies. Clearing the filter restores the entries. |
| Change a draft filter, cancel, then repeat and apply | Only applying changes the results. The number shown before applying matches the final count. |
| Open a profile and return at 348 px, 390 px and desktop widths | The original result is in view and focused. Names and controls remain legible without horizontal page scrolling. |
| Open a direct link with no approved image or price | The correct edition opens with both fallback labels and a route to the catalogue. |

Browsing requires no account. Sales, carts, stock, live prices and country filters are out of scope. A historical family tree, generation lineage and the Night Session theme remain future work.
