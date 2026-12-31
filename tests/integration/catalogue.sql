-- Synthetic data only. The runner creates a disposable PostgreSQL cluster.
CREATE FUNCTION pg_temp.expect_error(statement text, expected text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
    BEGIN
        EXECUTE statement;
    EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE = expected THEN RETURN; END IF;
        RAISE;
    END;
    RAISE EXCEPTION 'Expected SQLSTATE % for %', expected, statement;
END $$;

DO $$
BEGIN
    ASSERT (SELECT count(*) FROM pg_tables WHERE schemaname = 'public') = 13;
    ASSERT to_regclass('public.edition_market') IS NULL;
    INSERT INTO brand (slug, name) VALUES ('example', 'Example'), ('second', 'Second');
    INSERT INTO family (brand_id, name) VALUES (1, 'Series'), (2, 'Series');
    INSERT INTO generation (family_id, label) VALUES (1, 'First'), (2, 'First');
    INSERT INTO variant (generation_id, variant_key, name) VALUES (1, 'one', 'Test'), (1, 'two', 'Test');
    PERFORM pg_temp.expect_error($q$INSERT INTO family (brand_id,name) VALUES (1,'Series')$q$, '23505');
    PERFORM pg_temp.expect_error($q$INSERT INTO generation (family_id,label) VALUES (1,'First')$q$, '23505');
    PERFORM pg_temp.expect_error($q$INSERT INTO variant (generation_id,variant_key,name) VALUES (1,'one','Other')$q$, '23505');
    INSERT INTO edition (variant_id, color, release_year, limited_status)
        VALUES (1,'Blue',2025,'standard'), (1,'Blue Limited',2025,'limited');
    UPDATE edition SET release_year = 2024 WHERE edition_id = 1;
    ASSERT (SELECT count(*) FROM edition WHERE public_export) = 0;
    ASSERT (SELECT release_year FROM edition WHERE edition_id = 1) = 2024;

    INSERT INTO source (publisher, source_kind, url, version) VALUES
        ('Factory','manufacturer','https://example.invalid/catalogue','1'),
        ('Rate','rate_provider','https://example.invalid/rate','1'),
        ('Store','other','https://example.invalid/store','1');
    INSERT INTO import_batch (source_id,content_hash) VALUES (1,'a'), (2,'b'), (3,'c');
    PERFORM pg_temp.expect_error($q$INSERT INTO import_batch (source_id,content_hash) VALUES (1,'a')$q$, '23505');
    INSERT INTO staging_row (batch_id,locator) VALUES (1,'p1'), (2,'p1'), (3,'p1');
    BEGIN
        INSERT INTO staging_row (batch_id,locator) VALUES (1,'p2');
        INSERT INTO staging_row (batch_id,locator) VALUES (1,'p1');
        RAISE EXCEPTION 'Duplicate staging location accepted';
    EXCEPTION WHEN unique_violation THEN
        ASSERT NOT EXISTS (SELECT FROM staging_row WHERE locator = 'p2');
    END;

    INSERT INTO claim (row_id,item_key,field,raw_value) VALUES (1,'item','product_code','SHARED');
    INSERT INTO claim (row_id,item_key,field,raw_value,raw_unit,condition) VALUES
        (1,'sample-1','weight','1','g','unknown'),
        (1,'sample-2','weight','2','g','strung'),
        (1,'sample-3','weight','3','g','unstrung');
    INSERT INTO edition_claim VALUES (1,1),(2,1),(1,2),(1,3),(1,4);
    ASSERT (SELECT count(*) FROM edition_claim WHERE claim_id = 1) = 2;
    ASSERT (SELECT count(*) FROM claim WHERE field = 'weight' AND condition = 'unstrung') = 1;
    INSERT INTO review_event (scope,edition_id,claim_id,decision,reviewer,reason)
        VALUES ('claim',1,1,'rejected','test','conflict'), ('claim',2,1,'approved','test','confirmed');
    PERFORM pg_temp.expect_error($q$INSERT INTO review_event (scope,edition_id,claim_id,decision,reviewer,reason)
        VALUES ('claim',2,2,'approved','test','wrong edition')$q$, '23503');
    INSERT INTO asset (edition_id,source_id,path,alt) VALUES (1,1,'test.webp','Blue test frame');
    INSERT INTO review_event (scope,asset_id,decision,reviewer,reason) VALUES ('asset',1,'pending','test','check rights');
    ASSERT (SELECT permission FROM asset WHERE asset_id = 1) = 'pending';
END $$;
\echo Catalogue identity, import rollback, observations and evidence links passed

DO $$
BEGIN
    INSERT INTO claim (row_id,item_key,field,country_code,amount,currency,price_type,price_year,tax_basis) VALUES
        (1,'us','launch_price','US',199,'USD','msrp',2024,'excluded'),
        (1,'jp','launch_price','JP',100,'JPY','launch',2024,'included'),
        (3,'shop','launch_price','US',100,'USD','launch',2024,'unknown');
    INSERT INTO claim (row_id,item_key,field,country_code,observed_on)
        VALUES (1,'jp','launch_date','JP','2024-01-02');
    INSERT INTO claim (row_id,item_key,field,observed_on,amount,quantity,currency,quote_currency) VALUES
        (2,'valid','fx_rate','2024-01-02',1,100,'JPY','USD'),
        (2,'future','fx_rate','2024-01-03',1,100,'JPY','USD'),
        (2,'wrong','fx_rate','2024-01-02',1,100,'EUR','USD');
    INSERT INTO edition_claim SELECT 1, claim_id FROM claim WHERE claim_id >= 5;
    PERFORM pg_temp.expect_error('INSERT INTO launch_price VALUES (2,5)', '23503');
    PERFORM pg_temp.expect_error('INSERT INTO launch_price VALUES (1,1)', '23514');
    PERFORM pg_temp.expect_error('INSERT INTO launch_price VALUES (1,7)', '23514');
    PERFORM pg_temp.expect_error('INSERT INTO launch_price VALUES (1,6)', '23514');
    PERFORM pg_temp.expect_error('INSERT INTO launch_price VALUES (1,6,8,10)', '23514');
    PERFORM pg_temp.expect_error('INSERT INTO launch_price VALUES (1,6,8,11)', '23514');
    PERFORM pg_temp.expect_error('INSERT INTO launch_price VALUES (1,5,8,9)', '23514');
    INSERT INTO launch_price VALUES (1,5);
    PERFORM pg_temp.expect_error('INSERT INTO launch_price VALUES (1,5)', '23505');
    INSERT INTO review_event (scope,edition_id,claim_id,decision,reviewer,reason)
        VALUES ('price',1,5,'approved','test','verified');
    ASSERT (SELECT decision FROM current_price_review WHERE edition_id = 1) = 'approved';
    UPDATE launch_price SET price_claim_id = 6, date_claim_id = 8, rate_claim_id = 9 WHERE edition_id = 1;
    ASSERT (SELECT decision FROM current_price_review WHERE edition_id = 1) = 'pending';
    PERFORM pg_temp.expect_error($q$INSERT INTO review_event (scope,edition_id,claim_id,decision,reviewer,reason)
        VALUES ('price',1,5,'approved','test','stale')$q$, '23514');
    UPDATE launch_price SET price_claim_id = 5, date_claim_id = NULL, rate_claim_id = NULL WHERE edition_id = 1;
    ASSERT (SELECT decision FROM current_price_review WHERE edition_id = 1) = 'pending';
    PERFORM pg_temp.expect_error('UPDATE claim SET amount=1 WHERE claim_id=5', '23514');
    PERFORM pg_temp.expect_error('DELETE FROM review_event', '23514');
    PERFORM pg_temp.expect_error('DELETE FROM launch_price', '23514');
    PERFORM pg_temp.expect_error($q$INSERT INTO claim (row_id,item_key,field,raw_value)
        VALUES (1,'item','product_code','duplicate')$q$, '23505');
    PERFORM pg_temp.expect_error($q$INSERT INTO claim (row_id,item_key,field,country_code,amount,currency,price_type,price_year,tax_basis)
        VALUES (1,'zero','launch_price','US',0,'USD','msrp',2024,'excluded')$q$, '23514');
END $$;
\echo Price eligibility, invalidation, uniqueness and audit history passed
