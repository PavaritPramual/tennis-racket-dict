ALTER TABLE source
    ADD COLUMN intake_key nonblank UNIQUE,
    ADD COLUMN usage text NOT NULL DEFAULT 'internal_demo'
        CHECK (usage IN ('internal_demo', 'candidate'));
CREATE TRIGGER fixed_intake BEFORE UPDATE OF intake_key, usage ON source
FOR EACH ROW EXECUTE FUNCTION reject_rewrite();
