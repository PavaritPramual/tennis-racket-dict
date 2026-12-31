-- Applied transactionally by scripts/database.ts on PostgreSQL 18.
CREATE DOMAIN nonblank AS text CHECK (btrim(VALUE) <> '');
CREATE DOMAIN positive_amount AS numeric CHECK (VALUE > 0 AND VALUE < 'Infinity'::numeric);

CREATE TABLE brand (
    brand_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    name nonblank NOT NULL
);

CREATE TABLE family (
    family_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    brand_id bigint NOT NULL REFERENCES brand,
    name nonblank NOT NULL,
    UNIQUE (brand_id, name)
);

CREATE TABLE generation (
    generation_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    family_id bigint NOT NULL REFERENCES family,
    label nonblank NOT NULL,
    UNIQUE (family_id, label)
);

CREATE TABLE variant (
    variant_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    generation_id bigint NOT NULL REFERENCES generation,
    variant_key nonblank NOT NULL,
    name nonblank NOT NULL,
    UNIQUE (generation_id, variant_key)
);

CREATE TABLE edition (
    edition_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    variant_id bigint NOT NULL REFERENCES variant,
    release_year smallint CHECK (release_year BETWEEN 1000 AND 9999),
    color nonblank NOT NULL,
    edition_name nonblank,
    limited_status text NOT NULL DEFAULT 'unknown'
        CHECK (limited_status IN ('unknown','standard','limited')),
    public_export boolean NOT NULL DEFAULT false
);
CREATE INDEX edition_variant ON edition (variant_id);

CREATE TABLE source (
    source_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    publisher nonblank NOT NULL,
    source_kind text NOT NULL CHECK (source_kind IN ('manufacturer','rate_provider','other')),
    url nonblank NOT NULL,
    version nonblank NOT NULL,
    checked_at timestamptz NOT NULL DEFAULT now(),
    rights_status text NOT NULL DEFAULT 'pending'
        CHECK (rights_status IN ('pending','allowed','restricted')),
    credit nonblank
);

CREATE TABLE import_batch (
    batch_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source_id bigint NOT NULL REFERENCES source,
    content_hash nonblank NOT NULL,
    imported_at timestamptz NOT NULL DEFAULT now(),
    status text NOT NULL DEFAULT 'staged' CHECK (status IN ('staged','accepted','rejected')),
    UNIQUE (source_id, content_hash)
);

CREATE TABLE staging_row (
    row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    batch_id bigint NOT NULL REFERENCES import_batch,
    locator nonblank NOT NULL,
    raw_record jsonb,
    private_reference nonblank,
    match_status text NOT NULL DEFAULT 'pending'
        CHECK (match_status IN ('pending','matched','ambiguous','rejected')),
    UNIQUE (batch_id, locator)
);

-- One field from one observation. Specialised assertions use typed values.
CREATE TABLE claim (
    claim_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    row_id bigint NOT NULL REFERENCES staging_row,
    item_key nonblank NOT NULL,
    field nonblank NOT NULL,
    raw_value nonblank,
    raw_unit nonblank,
    condition text NOT NULL DEFAULT 'unknown' CHECK (condition IN ('strung','unstrung','unknown')),
    statistic nonblank,
    method nonblank,
    sample nonblank,
    country_code text CHECK (country_code ~ '^[A-Z]{2}$'),
    amount positive_amount,
    currency text CHECK (currency ~ '^[A-Z]{3}$'),
    price_type text CHECK (price_type IN ('msrp','launch')),
    price_year smallint CHECK (price_year BETWEEN 1000 AND 9999),
    tax_basis text CHECK (tax_basis IN ('included','excluded','unknown')),
    observed_on date CHECK (isfinite(observed_on)),
    quote_currency text CHECK (quote_currency ~ '^[A-Z]{3}$' AND quote_currency <> currency),
    quantity positive_amount,
    UNIQUE (row_id, item_key, field),
    CHECK ((raw_value IS NULL) = (field IN ('launch_price','launch_date','fx_rate'))),
    CHECK ((observed_on IS NOT NULL) = (field IN ('launch_date','fx_rate'))),
    CHECK (field NOT IN ('launch_price','launch_date') OR country_code IS NOT NULL),
    CHECK (num_nonnulls(amount, currency) =
           CASE WHEN field IN ('launch_price','fx_rate') THEN 2 ELSE 0 END),
    CHECK (num_nonnulls(price_type, price_year, tax_basis) =
           CASE WHEN field = 'launch_price' THEN 3 ELSE 0 END),
    CHECK (num_nonnulls(quote_currency, quantity) =
           CASE WHEN field = 'fx_rate' THEN 2 ELSE 0 END)
);

CREATE TABLE edition_claim (
    edition_id bigint REFERENCES edition,
    claim_id bigint REFERENCES claim,
    PRIMARY KEY (edition_id, claim_id)
);
CREATE INDEX edition_claim_evidence ON edition_claim (claim_id);

CREATE TABLE asset (
    asset_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    edition_id bigint NOT NULL REFERENCES edition,
    source_id bigint NOT NULL REFERENCES source,
    path nonblank NOT NULL,
    permission text NOT NULL DEFAULT 'pending' CHECK (permission IN ('pending','allowed','restricted')),
    alt nonblank NOT NULL
);

CREATE TABLE launch_price (
    edition_id bigint PRIMARY KEY REFERENCES edition,
    price_claim_id bigint NOT NULL,
    date_claim_id bigint,
    rate_claim_id bigint,
    FOREIGN KEY (edition_id, price_claim_id) REFERENCES edition_claim,
    FOREIGN KEY (edition_id, date_claim_id) REFERENCES edition_claim,
    FOREIGN KEY (edition_id, rate_claim_id) REFERENCES edition_claim,
    CHECK ((rate_claim_id IS NULL) = (date_claim_id IS NULL))
);

CREATE TABLE review_event (
    event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    scope text NOT NULL,
    edition_id bigint REFERENCES edition,
    claim_id bigint,
    date_claim_id bigint,
    rate_claim_id bigint,
    asset_id bigint REFERENCES asset,
    decision text NOT NULL CHECK (decision IN ('pending','approved','rejected')),
    reviewer nonblank NOT NULL,
    reviewed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    reason nonblank NOT NULL,
    FOREIGN KEY (edition_id, claim_id) REFERENCES edition_claim,
    FOREIGN KEY (edition_id, date_claim_id) REFERENCES edition_claim,
    FOREIGN KEY (edition_id, rate_claim_id) REFERENCES edition_claim,
    CHECK ((scope = 'asset' AND asset_id IS NOT NULL AND edition_id IS NULL AND claim_id IS NULL)
        OR (scope = 'edition' AND asset_id IS NULL AND edition_id IS NOT NULL AND claim_id IS NULL)
        OR (scope IN ('claim','price') AND asset_id IS NULL AND edition_id IS NOT NULL AND claim_id IS NOT NULL)),
    CHECK (scope = 'price' OR (date_claim_id IS NULL AND rate_claim_id IS NULL))
);
CREATE INDEX review_by_edition ON review_event (edition_id, scope, reviewed_at DESC, event_id DESC);

CREATE FUNCTION validate_price() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    price claim;
    launch claim;
    rate claim;
BEGIN
    SELECT * INTO price FROM claim WHERE claim_id = NEW.price_claim_id;
    IF price.field IS DISTINCT FROM 'launch_price' OR NOT EXISTS (
        SELECT FROM staging_row r JOIN import_batch b USING (batch_id) JOIN source s USING (source_id)
        WHERE r.row_id = price.row_id AND s.source_kind = 'manufacturer'
    ) THEN
        RAISE EXCEPTION 'Manufacturer launch evidence required' USING ERRCODE = '23514';
    END IF;

    IF price.currency = 'USD' THEN
        IF NEW.rate_claim_id IS NOT NULL OR NEW.date_claim_id IS NOT NULL THEN
            RAISE EXCEPTION 'USD needs no conversion' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
    END IF;

    SELECT * INTO launch FROM claim WHERE claim_id = NEW.date_claim_id;
    SELECT * INTO rate FROM claim WHERE claim_id = NEW.rate_claim_id;
    IF launch.field IS DISTINCT FROM 'launch_date' OR launch.country_code <> price.country_code
        OR rate.field IS DISTINCT FROM 'fx_rate' OR rate.observed_on > launch.observed_on
        OR NOT ((rate.currency = price.currency AND rate.quote_currency = 'USD')
             OR (rate.currency = 'USD' AND rate.quote_currency = price.currency))
        OR NOT EXISTS (
            SELECT FROM staging_row r JOIN import_batch b USING (batch_id) JOIN source s USING (source_id)
            WHERE r.row_id = rate.row_id AND s.source_kind = 'rate_provider'
        ) THEN
        RAISE EXCEPTION 'Matching launch date and historical USD rate required' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER check_price BEFORE INSERT OR UPDATE ON launch_price
FOR EACH ROW EXECUTE FUNCTION validate_price();

-- Lock before checking evidence so a stale reviewer cannot approve a new selection.
CREATE FUNCTION check_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.scope = 'price' THEN
        PERFORM FROM launch_price
         WHERE edition_id = NEW.edition_id AND price_claim_id = NEW.claim_id
           AND date_claim_id IS NOT DISTINCT FROM NEW.date_claim_id
           AND rate_claim_id IS NOT DISTINCT FROM NEW.rate_claim_id
         FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Review must match the current price' USING ERRCODE = '23514';
        END IF;
    END IF;
    NEW.reviewed_at := clock_timestamp();
    RETURN NEW;
END $$;
CREATE TRIGGER validate_review BEFORE INSERT ON review_event
FOR EACH ROW EXECUTE FUNCTION check_review();

CREATE FUNCTION request_price_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' OR NEW IS DISTINCT FROM OLD THEN
        INSERT INTO review_event (scope, edition_id, claim_id, date_claim_id, rate_claim_id, decision, reviewer, reason)
        VALUES ('price', NEW.edition_id, NEW.price_claim_id, NEW.date_claim_id, NEW.rate_claim_id,
                'pending', current_user, 'Price selection requires review');
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER queue_review AFTER INSERT OR UPDATE ON launch_price
FOR EACH ROW EXECUTE FUNCTION request_price_review();

CREATE VIEW current_price_review AS
SELECT DISTINCT ON (edition_id) edition_id, event_id, decision
FROM review_event WHERE scope = 'price'
ORDER BY edition_id, reviewed_at DESC, event_id DESC;

-- Keep historical evidence stable. Review rights independently of source identity.
CREATE FUNCTION reject_rewrite() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Cannot rewrite % evidence or identity', TG_TABLE_NAME USING ERRCODE = '23514';
END $$;
CREATE TRIGGER fixed_claim BEFORE UPDATE OR DELETE ON claim
FOR EACH ROW EXECUTE FUNCTION reject_rewrite();
CREATE TRIGGER fixed_history BEFORE UPDATE OR DELETE ON review_event
FOR EACH ROW EXECUTE FUNCTION reject_rewrite();
CREATE TRIGGER fixed_selection BEFORE UPDATE OF edition_id OR DELETE ON launch_price
FOR EACH ROW EXECUTE FUNCTION reject_rewrite();
CREATE TRIGGER fixed_source BEFORE UPDATE OF source_kind, publisher, url, version ON source
FOR EACH ROW EXECUTE FUNCTION reject_rewrite();
CREATE TRIGGER fixed_batch BEFORE UPDATE OF source_id, content_hash ON import_batch
FOR EACH ROW EXECUTE FUNCTION reject_rewrite();
CREATE TRIGGER fixed_location BEFORE UPDATE OF batch_id, locator, raw_record, private_reference ON staging_row
FOR EACH ROW EXECUTE FUNCTION reject_rewrite();
CREATE TRIGGER fixed_asset BEFORE UPDATE OF edition_id, source_id, path ON asset
FOR EACH ROW EXECUTE FUNCTION reject_rewrite();
