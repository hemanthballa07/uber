BEGIN;

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'rides'::regclass
          AND contype = 'c'
          AND (
              pg_get_constraintdef(oid) ILIKE '%latitude%'
              OR pg_get_constraintdef(oid) ILIKE '%longitude%'
          )
    LOOP
        EXECUTE format('ALTER TABLE rides DROP CONSTRAINT %I', r.conname);
    END LOOP;
END $$;

ALTER TABLE rides
    ADD CONSTRAINT chk_pickup_latitude CHECK (pickup_latitude BETWEEN -90 AND 90),
    ADD CONSTRAINT chk_pickup_longitude CHECK (pickup_longitude BETWEEN -180 AND 180),
    ADD CONSTRAINT chk_destination_latitude CHECK (destination_latitude BETWEEN -90 AND 90),
    ADD CONSTRAINT chk_destination_longitude CHECK (destination_longitude BETWEEN -180 AND 180);

COMMIT;