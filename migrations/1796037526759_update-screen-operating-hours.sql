-- Up Migration

-- ==========================================
-- 1. SET DEFAULT OPERATING HOURS
-- ==========================================

ALTER TABLE screens
    ALTER COLUMN first_show_time SET DEFAULT '09:00',
    ALTER COLUMN closing_time SET DEFAULT '23:00';


-- ==========================================
-- 2. UPDATE EXISTING SCREENS
-- ==========================================

UPDATE screens
SET
    first_show_time = '09:00',
    closing_time = '23:00';


-- ==========================================
-- 3. UPDATE OPERATING HOURS VALIDATION
-- ==========================================

CREATE OR REPLACE FUNCTION validate_show_operating_hours()
RETURNS TRIGGER AS $$

DECLARE
    v_first_show_time TIME;
    v_closing_time TIME;
    v_timezone VARCHAR(64);
    v_local_start TIMESTAMP;

BEGIN

    SELECT
        first_show_time,
        closing_time,
        timezone
    INTO
        v_first_show_time,
        v_closing_time,
        v_timezone
    FROM screens
    WHERE id = NEW.screen_id
      AND is_active = TRUE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Screen does not exist or is inactive';
    END IF;


    -- Convert show start into the screen's local timezone.

    v_local_start := NEW.starts_at AT TIME ZONE v_timezone;


    -- First show must not start before 09:00.

    IF v_local_start::TIME < v_first_show_time THEN
        RAISE EXCEPTION
            'Show starts before screen opening time';
    END IF;


    -- No NEW show can start at or after 23:00.

    IF v_local_start::TIME >= v_closing_time THEN
        RAISE EXCEPTION
            'New shows cannot start at or after normal closing time';
    END IF;


    -- Intentionally do not restrict ends_at.
    -- The final show may finish after 23:00 or after midnight.

    RETURN NEW;

END;
$$ LANGUAGE plpgsql;

-- Down Migration

-- ==========================================
-- 1. RESTORE PREVIOUS OPERATING HOURS
-- ==========================================

UPDATE screens
SET
    first_show_time = CASE screen_number
        WHEN 1 THEN '09:00'::TIME
        WHEN 2 THEN '09:30'::TIME
        WHEN 3 THEN '10:00'::TIME
        WHEN 4 THEN '09:15'::TIME
        WHEN 5 THEN '10:30'::TIME
        ELSE '09:00'::TIME
    END,

    closing_time = '23:30';


-- ==========================================
-- 2. REMOVE NEW DEFAULTS
-- ==========================================

ALTER TABLE screens
    ALTER COLUMN first_show_time DROP DEFAULT,
    ALTER COLUMN closing_time DROP DEFAULT;


-- ==========================================
-- 3. RESTORE ORIGINAL VALIDATION
-- ==========================================

CREATE OR REPLACE FUNCTION validate_show_operating_hours()
RETURNS TRIGGER AS $$

DECLARE
    v_first_show_time TIME;
    v_closing_time TIME;
    v_timezone VARCHAR(64);
    v_local_start TIMESTAMP;
    v_local_end TIMESTAMP;

BEGIN

    SELECT
        first_show_time,
        closing_time,
        timezone
    INTO
        v_first_show_time,
        v_closing_time,
        v_timezone
    FROM screens
    WHERE id = NEW.screen_id
      AND is_active = TRUE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Screen does not exist or is inactive';
    END IF;

    v_local_start := NEW.starts_at AT TIME ZONE v_timezone;
    v_local_end := NEW.ends_at AT TIME ZONE v_timezone;

    IF v_local_start::DATE <> v_local_end::DATE THEN
        RAISE EXCEPTION 'Overnight shows are not supported';
    END IF;

    IF v_local_start::TIME < v_first_show_time THEN
        RAISE EXCEPTION 'Show starts before screen opening time';
    END IF;

    IF v_local_end::TIME > v_closing_time THEN
        RAISE EXCEPTION 'Show finishes after screen closing time';
    END IF;

    RETURN NEW;

END;
$$ LANGUAGE plpgsql;