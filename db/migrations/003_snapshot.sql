-- Only these final views are readable after the exporter switches roles.
CREATE SCHEMA catalogue;
CREATE ROLE racket_snapshot_reader NOLOGIN NOINHERIT;
GRANT USAGE ON SCHEMA catalogue TO racket_snapshot_reader;

CREATE VIEW catalogue.latest AS
SELECT DISTINCT ON (scope,edition_id,claim_id,asset_id)
       scope, edition_id, claim_id, asset_id, decision
FROM review_event
WHERE scope <> 'price'
ORDER BY scope,edition_id,claim_id,asset_id,reviewed_at DESC,event_id DESC;

CREATE VIEW catalogue.evidence AS
SELECT ec.edition_id, c.claim_id, c.field, c.raw_value, c.raw_unit, c.condition,
       c.row_id, c.item_key, c.amount, c.currency, c.country_code, c.price_type, c.tax_basis,
       s.url, s.credit
FROM edition_claim ec
JOIN catalogue.latest l USING (edition_id,claim_id)
JOIN claim c USING (claim_id)
JOIN staging_row r USING (row_id)
JOIN import_batch b USING (batch_id)
JOIN source s USING (source_id)
WHERE l.scope='claim' AND l.decision='approved'
  AND r.match_status='matched' AND b.status='accepted'
  AND s.usage='candidate' AND s.rights_status='allowed'
  AND (c.field <> 'launch_price' OR s.source_kind='manufacturer');

-- Match the actual reviewed identity. An editorial change cannot reuse old evidence.
CREATE VIEW catalogue.editions AS
SELECT e.edition_id, v.variant_id, b.name AS brand, f.name AS family, v.name AS model,
       e.color, e.release_year, e.edition_name, e.limited_status, proof.url, proof.credit
FROM edition e JOIN variant v USING (variant_id)
JOIN generation g USING (generation_id)
JOIN family f USING (family_id)
JOIN brand b USING (brand_id)
JOIN catalogue.latest l USING (edition_id)
JOIN LATERAL (
    SELECT url,credit FROM catalogue.evidence ev
    WHERE ev.edition_id=e.edition_id
      AND CASE WHEN ev.field='identity' THEN ev.raw_value::jsonb END =
        jsonb_build_object('brandSlug',b.slug,'brand',b.name,'family',f.name,'generation',g.label,
          'variantKey',v.variant_key,'model',v.name,'color',e.color,'releaseYear',e.release_year,
          'editionName',e.edition_name,'limitedStatus',e.limited_status)
    ORDER BY ev.claim_id LIMIT 1
) proof ON true
WHERE e.public_export AND l.scope='edition' AND l.decision='approved';

CREATE VIEW catalogue.specs AS
SELECT c.edition_id, c.field, c.raw_value, c.raw_unit, c.condition, c.url, c.credit
FROM catalogue.evidence c
WHERE c.field IN ('product_code','alias','head_size','weight','balance','length','swingweight','stiffness','beam')
  AND EXISTS (SELECT FROM catalogue.editions e WHERE e.edition_id=c.edition_id)
UNION ALL
SELECT m.edition_id, 'pattern', m.raw_value || 'x' || x.raw_value, NULL, 'unknown', m.url, m.credit
FROM catalogue.evidence m JOIN catalogue.evidence x USING (edition_id,row_id,item_key)
WHERE m.field='mains' AND x.field='crosses'
  AND EXISTS (SELECT FROM catalogue.editions e WHERE e.edition_id=m.edition_id);

CREATE VIEW catalogue.images AS
SELECT a.edition_id,a.path,a.alt,s.url,s.credit
FROM asset a JOIN source s USING (source_id)
JOIN catalogue.latest l USING (asset_id)
WHERE l.scope='asset' AND l.decision='approved' AND a.permission='allowed'
  AND s.usage='candidate' AND s.rights_status='allowed'
  AND EXISTS (SELECT FROM catalogue.editions e WHERE e.edition_id=a.edition_id);

-- Withhold a lower-priority selection or any unresolved top-tier conflict.
CREATE VIEW catalogue.prices AS
WITH usd AS (
  SELECT *, (country_code='US' AND price_type='msrp') AS official
  FROM catalogue.evidence WHERE field='launch_price' AND currency='USD'
)
SELECT p.edition_id, round(c.amount * 100)::text AS cents, c.official, c.tax_basis, c.url,c.credit
FROM launch_price p JOIN current_price_review r USING (edition_id)
JOIN usd c ON c.edition_id=p.edition_id AND c.claim_id=p.price_claim_id
WHERE r.decision='approved' AND p.rate_claim_id IS NULL AND round(c.amount * 100)>0
  AND EXISTS (SELECT FROM catalogue.editions e WHERE e.edition_id=p.edition_id)
  AND NOT EXISTS (
    SELECT FROM usd other WHERE other.edition_id=p.edition_id AND (
       (other.official AND NOT c.official)
       OR (other.official=c.official AND (other.amount,other.tax_basis) <> (c.amount,c.tax_basis))
    )
  );

GRANT SELECT ON catalogue.editions, catalogue.specs, catalogue.images, catalogue.prices
TO racket_snapshot_reader;
