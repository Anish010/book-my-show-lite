
-- Up Migration

-- ==========================================
-- 1. MOVIES: CATALOGUE AND SCHEDULING FIELDS
-- ==========================================

ALTER TABLE movies
    ADD COLUMN genres JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN is_schedulable BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN schedule_weight NUMERIC(6,2) NOT NULL DEFAULT 1.00,
    ADD COLUMN metadata_synced_at TIMESTAMPTZ;

ALTER TABLE movies
    ADD CONSTRAINT chk_movies_genres_array
        CHECK (jsonb_typeof(genres) = 'array'),
    ADD CONSTRAINT chk_movies_schedule_weight
        CHECK (schedule_weight > 0);

CREATE INDEX idx_movies_active_schedulable
    ON movies (is_active, is_schedulable);


-- ==========================================
-- 2. USERS: ADMIN AUTHORIZATION
-- ==========================================

ALTER TABLE users
    ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'CUSTOMER';

ALTER TABLE users
    ADD CONSTRAINT chk_users_role
        CHECK (role IN ('CUSTOMER', 'ADMIN'));


-- ==========================================
-- 3. SCREENS
-- ==========================================

CREATE TABLE screens (
    id BIGSERIAL PRIMARY KEY,
    screen_number SMALLINT NOT NULL,
    name VARCHAR(50) NOT NULL,
    first_show_time TIME NOT NULL,
    closing_time TIME NOT NULL,
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_screens_number
        UNIQUE (screen_number),

    CONSTRAINT chk_screen_operating_hours
        CHECK (closing_time > first_show_time),

    CONSTRAINT chk_screen_number
        CHECK (screen_number > 0)
);


-- Create five screens.
-- Existing screen configuration is never overwritten.

INSERT INTO screens (
    screen_number,
    name,
    first_show_time,
    closing_time,
    timezone
)
VALUES
    (1, 'Screen 1', '09:00', '23:30', 'Asia/Kolkata'),
    (2, 'Screen 2', '09:30', '23:30', 'Asia/Kolkata'),
    (3, 'Screen 3', '10:00', '23:30', 'Asia/Kolkata'),
    (4, 'Screen 4', '09:15', '23:30', 'Asia/Kolkata'),
    (5, 'Screen 5', '10:30', '23:30', 'Asia/Kolkata')
ON CONFLICT (screen_number)
DO NOTHING;


-- ==========================================
-- 4. PHYSICAL SCREEN SEATS
-- ==========================================

CREATE TABLE screen_seats (
    id BIGSERIAL PRIMARY KEY,

    screen_id BIGINT NOT NULL
        REFERENCES screens(id) ON DELETE RESTRICT,

    seat_label VARCHAR(5) NOT NULL,
    row_label CHAR(1) NOT NULL,
    seat_number SMALLINT NOT NULL,
    seat_type VARCHAR(20) NOT NULL DEFAULT 'REGULAR',
    base_price_paise BIGINT NOT NULL DEFAULT 15000,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_screen_seat_label
        UNIQUE (screen_id, seat_label),

    CONSTRAINT uq_screen_row_seat
        UNIQUE (screen_id, row_label, seat_number),

    CONSTRAINT chk_screen_seat_row
        CHECK (row_label BETWEEN 'A' AND 'J'),

    CONSTRAINT chk_screen_seat_number
        CHECK (seat_number BETWEEN 1 AND 10),

    CONSTRAINT chk_screen_seat_price
        CHECK (base_price_paise >= 0)
);


-- Generate 100 physical seats per screen.

INSERT INTO screen_seats (
    screen_id,
    seat_label,
    row_label,
    seat_number,
    base_price_paise
)
SELECT
    sc.id,
    CHR(64 + rows.row_number) || seats.seat_number::TEXT,
    CHR(64 + rows.row_number),
    seats.seat_number,
    15000
FROM screens sc
CROSS JOIN GENERATE_SERIES(1, 10)
    AS rows(row_number)
CROSS JOIN GENERATE_SERIES(1, 10)
    AS seats(seat_number);


-- ==========================================
-- 5. SHOWS: PREPARE FOR SCREEN SCHEDULING
-- ==========================================

-- Abort if existing shows cannot be mapped safely.

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM shows) THEN
        RAISE EXCEPTION
            'Existing shows found. Map existing shows to screens before applying this migration.';
    END IF;
END;
$$;


ALTER TABLE shows
    ADD COLUMN screen_id BIGINT NOT NULL
        REFERENCES screens(id),

    ADD COLUMN ends_at TIMESTAMPTZ NOT NULL,

    ADD COLUMN schedule_source VARCHAR(10)
        NOT NULL DEFAULT 'AUTO',

    ADD COLUMN updated_at TIMESTAMPTZ
        NOT NULL DEFAULT NOW(),

    ADD COLUMN updated_by UUID
        REFERENCES users(id) ON DELETE SET NULL;


ALTER TABLE shows
    ADD CONSTRAINT chk_shows_end_time
        CHECK (ends_at > starts_at),

    ADD CONSTRAINT chk_shows_schedule_source
        CHECK (schedule_source IN ('AUTO', 'MANUAL'));


CREATE INDEX idx_shows_screen_start
    ON shows (screen_id, starts_at);

CREATE INDEX idx_shows_movie_screen_start
    ON shows (movie_id, screen_id, starts_at);


-- ==========================================
-- 6. PREVENT OVERLAPPING SHOWS
-- ==========================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- This constraint prevents actual time overlap.
-- The 20-minute gap is enforced separately below.

ALTER TABLE shows
    ADD CONSTRAINT ex_shows_screen_overlap
    EXCLUDE USING gist (
        screen_id WITH =,
        tstzrange(starts_at, ends_at, '[)') WITH &&
    );


-- ==========================================
-- 7. VALIDATE 20-MINUTE GAP
-- ==========================================

CREATE OR REPLACE FUNCTION validate_show_gap()
RETURNS TRIGGER AS $$
BEGIN

    -- Serialize scheduling operations for this screen.
    -- Other transactions scheduling the same screen must wait.

    PERFORM pg_advisory_xact_lock(
        hashtextextended('show-screen:' || NEW.screen_id::TEXT, 0)
    );

    IF EXISTS (
        SELECT 1
        FROM shows s
        WHERE s.screen_id = NEW.screen_id
          AND s.id IS DISTINCT FROM NEW.id

          -- Existing show must not start before
          -- the new show finishes plus 20 minutes.

          AND s.starts_at < NEW.ends_at + INTERVAL '20 minutes'

          -- Existing show must not finish after
          -- the new show starts minus 20 minutes.

          AND s.ends_at > NEW.starts_at - INTERVAL '20 minutes'
    ) THEN

        RAISE EXCEPTION
            'Minimum 20-minute gap required between shows on the same screen';

    END IF;

    RETURN NEW;

END;
$$ LANGUAGE plpgsql;


CREATE TRIGGER trg_validate_show_gap
BEFORE INSERT OR UPDATE OF screen_id, starts_at, ends_at
ON shows
FOR EACH ROW
EXECUTE FUNCTION validate_show_gap();


-- ==========================================
-- 8. VALIDATE SCREEN OPERATING HOURS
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


CREATE TRIGGER trg_validate_show_operating_hours
BEFORE INSERT OR UPDATE OF screen_id, starts_at, ends_at
ON shows
FOR EACH ROW
EXECUTE FUNCTION validate_show_operating_hours();


-- ==========================================
-- 9. PROTECT SHOWS WITH BOOKINGS
-- ==========================================

CREATE OR REPLACE FUNCTION protect_booked_shows()
RETURNS TRIGGER AS $$

DECLARE
    v_has_bookings BOOLEAN;

BEGIN

    SELECT EXISTS (
        SELECT 1
        FROM booking_seats bs
        INNER JOIN show_seats ss
            ON ss.id = bs.show_seat_id
        WHERE ss.show_id = OLD.id
    )
    INTO v_has_bookings;


    -- DELETE must be handled separately.
    -- NEW is not available during DELETE.

    IF TG_OP = 'DELETE' THEN

        IF v_has_bookings THEN
            RAISE EXCEPTION
                'Cannot delete a show with existing bookings';
        END IF;

        RETURN OLD;

    END IF;


    -- UPDATE protection.

    IF v_has_bookings THEN

        IF (
            OLD.movie_id IS DISTINCT FROM NEW.movie_id
            OR OLD.screen_id IS DISTINCT FROM NEW.screen_id
            OR OLD.starts_at IS DISTINCT FROM NEW.starts_at
            OR OLD.ends_at IS DISTINCT FROM NEW.ends_at
        ) THEN

            RAISE EXCEPTION
                'Cannot modify a show with existing bookings';

        END IF;

    END IF;

    RETURN NEW;

END;
$$ LANGUAGE plpgsql;


CREATE TRIGGER trg_protect_booked_shows
BEFORE UPDATE OR DELETE
ON shows
FOR EACH ROW
EXECUTE FUNCTION protect_booked_shows();


-- Down Migration


-- ==========================================
-- 1. REMOVE SHOW TRIGGERS AND FUNCTIONS
-- ==========================================

DROP TRIGGER IF EXISTS trg_protect_booked_shows ON shows;
DROP FUNCTION IF EXISTS protect_booked_shows();

DROP TRIGGER IF EXISTS trg_validate_show_operating_hours ON shows;
DROP FUNCTION IF EXISTS validate_show_operating_hours();

DROP TRIGGER IF EXISTS trg_validate_show_gap ON shows;
DROP FUNCTION IF EXISTS validate_show_gap();


-- ==========================================
-- 2. REMOVE SHOW CONSTRAINTS AND INDEXES
-- ==========================================

ALTER TABLE shows
    DROP CONSTRAINT IF EXISTS ex_shows_screen_overlap,
    DROP CONSTRAINT IF EXISTS chk_shows_schedule_source,
    DROP CONSTRAINT IF EXISTS chk_shows_end_time;

DROP INDEX IF EXISTS idx_shows_movie_screen_start;
DROP INDEX IF EXISTS idx_shows_screen_start;


-- ==========================================
-- 3. RESTORE ORIGINAL SHOWS STRUCTURE
-- ==========================================

ALTER TABLE shows
    DROP COLUMN IF EXISTS updated_by,
    DROP COLUMN IF EXISTS updated_at,
    DROP COLUMN IF EXISTS schedule_source,
    DROP COLUMN IF EXISTS ends_at,
    DROP COLUMN IF EXISTS screen_id;


-- ==========================================
-- 4. REMOVE PHYSICAL SEATS AND SCREENS
-- ==========================================

DROP TABLE IF EXISTS screen_seats;
DROP TABLE IF EXISTS screens;


-- ==========================================
-- 5. REMOVE USER ROLE
-- ==========================================

ALTER TABLE users
    DROP CONSTRAINT IF EXISTS chk_users_role;

ALTER TABLE users
    DROP COLUMN IF EXISTS role;


-- ==========================================
-- 6. RESTORE MOVIES STRUCTURE
-- ==========================================

ALTER TABLE movies
    DROP CONSTRAINT IF EXISTS chk_movies_schedule_weight,
    DROP CONSTRAINT IF EXISTS chk_movies_genres_array;

DROP INDEX IF EXISTS idx_movies_active_schedulable;

ALTER TABLE movies
    DROP COLUMN IF EXISTS metadata_synced_at,
    DROP COLUMN IF EXISTS schedule_weight,
    DROP COLUMN IF EXISTS is_schedulable,
    DROP COLUMN IF EXISTS is_active,
    DROP COLUMN IF EXISTS genres;
