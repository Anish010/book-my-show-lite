-- Up Migration

-- The current database has no movies or shows.
-- Fail safely if data was added after our preflight checks.
DO $migration$
BEGIN
    IF EXISTS (SELECT 1 FROM movies) THEN
        RAISE EXCEPTION
            'Migration stopped: movies table is no longer empty. Review before migrating.';
    END IF;

    IF EXISTS (SELECT 1 FROM shows) THEN
        RAISE EXCEPTION
            'Migration stopped: shows table is no longer empty. Review before migrating.';
    END IF;
END;
$migration$;


-- =========================================================
-- 1. MOVIES: REMOVE TMDB-SPECIFIC DATABASE DEPENDENCIES
-- =========================================================

ALTER TABLE movies
    DROP CONSTRAINT IF EXISTS movies_tmdb_id_unique;

ALTER TABLE movies
    DROP CONSTRAINT IF EXISTS movies_tmdb_id_positive;

ALTER TABLE movies
    DROP COLUMN IF EXISTS tmdb_id;

ALTER TABLE movies
    DROP COLUMN IF EXISTS metadata_synced_at;

ALTER TABLE movies
    RENAME COLUMN poster_path TO poster_url;

ALTER TABLE movies
    RENAME COLUMN backdrop_path TO backdrop_url;

ALTER TABLE movies
    ALTER COLUMN poster_url TYPE TEXT;

ALTER TABLE movies
    ALTER COLUMN backdrop_url TYPE TEXT;

-- Admin-created movies are eligible for scheduling by default.
ALTER TABLE movies
    ALTER COLUMN is_schedulable SET DEFAULT TRUE;

-- Record which admin created each movie.
ALTER TABLE movies
    ADD COLUMN created_by UUID NOT NULL;

ALTER TABLE movies
    ADD CONSTRAINT movies_created_by_fkey
    FOREIGN KEY (created_by)
    REFERENCES users(id)
    ON DELETE RESTRICT;


-- =========================================================
-- 2. SCREENS: CLARIFY NORMAL OPERATING TIME
-- =========================================================

ALTER TABLE screens
    DROP CONSTRAINT IF EXISTS chk_screen_operating_hours;

ALTER TABLE screens
    RENAME COLUMN closing_time TO last_show_start_time;

-- Apply the agreed default to all five screens.
UPDATE screens
SET
    first_show_time = TIME '09:00:00',
    last_show_start_time = TIME '23:00:00',
    timezone = 'Asia/Kolkata';

ALTER TABLE screens
    ALTER COLUMN first_show_time SET DEFAULT TIME '09:00:00';

ALTER TABLE screens
    ALTER COLUMN last_show_start_time SET DEFAULT TIME '23:00:00';

ALTER TABLE screens
    ADD CONSTRAINT chk_screen_operating_hours
    CHECK (last_show_start_time > first_show_time);


-- =========================================================
-- 3. SHOWS: CREATION AND CANCELLATION AUDIT
-- =========================================================

-- The existing updated_by represents the admin associated
-- with show creation. Rename it to reflect its purpose.
ALTER TABLE shows
    DROP CONSTRAINT IF EXISTS shows_updated_by_fkey;

ALTER TABLE shows
    RENAME COLUMN updated_by TO created_by;

ALTER TABLE shows
    ADD CONSTRAINT shows_created_by_fkey
    FOREIGN KEY (created_by)
    REFERENCES users(id)
    ON DELETE RESTRICT;

ALTER TABLE shows
    ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED',
    ADD COLUMN cancelled_at TIMESTAMPTZ,
    ADD COLUMN cancelled_by UUID,
    ADD COLUMN cancellation_reason TEXT;

ALTER TABLE shows
    ADD CONSTRAINT chk_shows_status
    CHECK (status IN ('SCHEDULED', 'CANCELLED'));

ALTER TABLE shows
    ADD CONSTRAINT shows_cancelled_by_fkey
    FOREIGN KEY (cancelled_by)
    REFERENCES users(id)
    ON DELETE RESTRICT;

ALTER TABLE shows
    ADD CONSTRAINT chk_shows_cancellation_state
    CHECK (
        (
            status = 'SCHEDULED'
            AND cancelled_at IS NULL
            AND cancelled_by IS NULL
        )
        OR
        (
            status = 'CANCELLED'
            AND cancelled_at IS NOT NULL
            AND cancelled_by IS NOT NULL
        )
    );


-- =========================================================
-- 4. OVERLAP PROTECTION: CANCELLED SHOWS RELEASE THEIR SLOT
-- =========================================================

ALTER TABLE shows
    DROP CONSTRAINT IF EXISTS ex_shows_screen_overlap;

ALTER TABLE shows
    ADD CONSTRAINT ex_shows_screen_overlap
    EXCLUDE USING gist (
        screen_id WITH =,
        tstzrange(starts_at, ends_at, '[)') WITH &&
    )
    WHERE (status = 'SCHEDULED');


-- =========================================================
-- 5. 20-MINUTE GAP VALIDATION
-- =========================================================

CREATE OR REPLACE FUNCTION public.validate_show_gap()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $function$
BEGIN
    -- Cancelled shows do not reserve a slot.
    IF NEW.status <> 'SCHEDULED' THEN
        RETURN NEW;
    END IF;

    -- Serialize scheduling operations for this screen.
    PERFORM pg_advisory_xact_lock(
        hashtextextended('show-screen:' || NEW.screen_id::TEXT, 0)
    );

    IF EXISTS (
        SELECT 1
        FROM shows s
        WHERE s.screen_id = NEW.screen_id
          AND s.id IS DISTINCT FROM NEW.id
          AND s.status = 'SCHEDULED'

          -- Existing show must not start before the
          -- new show finishes plus 20 minutes.
          AND s.starts_at < NEW.ends_at + INTERVAL '20 minutes'

          -- Existing show must not finish after the
          -- new show starts minus 20 minutes.
          AND s.ends_at > NEW.starts_at - INTERVAL '20 minutes'
    ) THEN
        RAISE EXCEPTION
            'Minimum 20-minute gap required between scheduled shows on the same screen.';
    END IF;

    RETURN NEW;
END;
$function$;


-- =========================================================
-- 6. OPERATING-HOURS VALIDATION
-- =========================================================

CREATE OR REPLACE FUNCTION public.validate_show_operating_hours()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $function$
DECLARE
    v_first_show_time TIME;
    v_last_show_start_time TIME;
    v_timezone VARCHAR(64);
    v_screen_active BOOLEAN;

    v_movie_duration INTEGER;
    v_movie_active BOOLEAN;
    v_movie_schedulable BOOLEAN;

    v_local_start TIMESTAMP;
    v_expected_end TIMESTAMPTZ;
BEGIN
    IF NEW.status = 'CANCELLED' THEN
        RETURN NEW;
    END IF;

    SELECT
        sc.first_show_time,
        sc.last_show_start_time,
        sc.timezone,
        sc.is_active,
        m.duration_min,
        m.is_active,
        m.is_schedulable
    INTO
        v_first_show_time,
        v_last_show_start_time,
        v_timezone,
        v_screen_active,
        v_movie_duration,
        v_movie_active,
        v_movie_schedulable
    FROM screens sc
    INNER JOIN movies m ON m.id = NEW.movie_id
    WHERE sc.id = NEW.screen_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Screen or movie does not exist.';
    END IF;

    IF v_screen_active IS NOT TRUE THEN
        RAISE EXCEPTION 'Cannot schedule a show on an inactive screen.';
    END IF;

    IF v_movie_active IS NOT TRUE OR v_movie_schedulable IS NOT TRUE THEN
        RAISE EXCEPTION 'Movie is not active and eligible for scheduling.';
    END IF;

    -- Convert the show start into the screen's local time.
    v_local_start := NEW.starts_at AT TIME ZONE v_timezone;

    IF v_local_start::TIME < v_first_show_time THEN
        RAISE EXCEPTION
            'Show cannot start before the screen first-show time: %.',
            v_first_show_time;
    END IF;

    -- 11 PM is the latest normal show-start time.
    -- The movie is allowed to finish after 11 PM or midnight.
    IF v_local_start::TIME >= v_last_show_start_time THEN
        RAISE EXCEPTION
            'New shows must start before the screen last-show-start time: %.',
            v_last_show_start_time;
    END IF;

    -- The stored end time must match the movie duration.
    v_expected_end :=
        NEW.starts_at + make_interval(mins => v_movie_duration);

    IF NEW.ends_at IS DISTINCT FROM v_expected_end THEN
        RAISE EXCEPTION
            'Show end time must match the movie duration of % minutes.',
            v_movie_duration;
    END IF;

    -- Intentionally no same-day or 11 PM end-time restriction.
    RETURN NEW;
END;
$function$;


-- =========================================================
-- 7. SHOW IMMUTABILITY AND CANCELLATION PROTECTION
-- =========================================================

CREATE OR REPLACE FUNCTION public.protect_show_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $function$
DECLARE
    v_has_bookings BOOLEAN;
BEGIN
    -- Shows must be cancelled, never deleted.
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION
            'Shows cannot be deleted. Cancel the show instead.';
    END IF;

    IF OLD.status <> 'SCHEDULED' THEN
        RAISE EXCEPTION
            'Only scheduled shows can be cancelled. Cancelled shows are immutable.';
    END IF;

    -- The only permitted update is SCHEDULED -> CANCELLED.
    IF NEW.status <> 'CANCELLED' THEN
        RAISE EXCEPTION
            'A scheduled show cannot be modified. Only cancellation is allowed.';
    END IF;

    -- Prevent changes to the original show details.
    IF ROW(
        NEW.id,
        NEW.movie_id,
        NEW.screen_id,
        NEW.starts_at,
        NEW.ends_at,
        NEW.created_at,
        NEW.schedule_source,
        NEW.created_by
    ) IS DISTINCT FROM ROW(
        OLD.id,
        OLD.movie_id,
        OLD.screen_id,
        OLD.starts_at,
        OLD.ends_at,
        OLD.created_at,
        OLD.schedule_source,
        OLD.created_by
    ) THEN
        RAISE EXCEPTION
            'Movie, screen, timing and creation details cannot be changed.';
    END IF;

    IF NEW.cancelled_at IS NULL OR NEW.cancelled_by IS NULL THEN
        RAISE EXCEPTION
            'Cancellation timestamp and admin ID are required.';
    END IF;

    -- Until booking/refund cancellation is implemented,
    -- reject cancellation if any booking is associated.
    SELECT EXISTS (
        SELECT 1
        FROM show_seats ss
        LEFT JOIN booking_seats bs
            ON bs.show_seat_id = ss.id
        WHERE ss.show_id = OLD.id
          AND (
              ss.status = 'BOOKED'
              OR bs.show_seat_id IS NOT NULL
          )
    )
    INTO v_has_bookings;

    IF v_has_bookings THEN
        RAISE EXCEPTION
            'Cannot cancel a show with existing booking associations. Booking cancellation and refund handling is required first.';
    END IF;

    NEW.updated_at := NOW();

    RETURN NEW;
END;
$function$;


-- Replace the old booked-only protection trigger.
DROP TRIGGER IF EXISTS trg_protect_booked_shows ON shows;

CREATE TRIGGER trg_protect_show_immutability
BEFORE UPDATE OR DELETE ON shows
FOR EACH ROW
EXECUTE FUNCTION public.protect_show_immutability();

-- Remove the old function, which is no longer used.
DROP FUNCTION IF EXISTS public.protect_booked_shows();

-- Down Migration

-- Refuse unsafe rollback when new scheduling behaviour is in use.
DO $migration$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM shows
        WHERE status = 'CANCELLED'
    ) THEN
        RAISE EXCEPTION
            'Rollback stopped: cancelled shows exist. Preserve cancellation history.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM shows s
        INNER JOIN screens sc ON sc.id = s.screen_id
        WHERE
            (s.starts_at AT TIME ZONE sc.timezone)::DATE
                <> (s.ends_at AT TIME ZONE sc.timezone)::DATE
            OR
            (s.ends_at AT TIME ZONE sc.timezone)::TIME
                > sc.last_show_start_time
    ) THEN
        RAISE EXCEPTION
            'Rollback stopped: shows extend beyond the previous operating-hours limit.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM movies
        WHERE LENGTH(poster_url) > 500
           OR LENGTH(backdrop_url) > 500
    ) THEN
        RAISE EXCEPTION
            'Rollback stopped: an image URL exceeds the old 500-character column limit.';
    END IF;
END;
$migration$;


-- 1. Restore the original show protection trigger.

DROP TRIGGER IF EXISTS trg_protect_show_immutability ON shows;

CREATE OR REPLACE FUNCTION public.protect_booked_shows()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $function$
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

    IF TG_OP = 'DELETE' THEN
        IF v_has_bookings THEN
            RAISE EXCEPTION
                'Cannot delete a show with existing bookings';
        END IF;

        RETURN OLD;
    END IF;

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
$function$;

CREATE TRIGGER trg_protect_booked_shows
BEFORE DELETE OR UPDATE ON shows
FOR EACH ROW
EXECUTE FUNCTION public.protect_booked_shows();

DROP FUNCTION IF EXISTS public.protect_show_immutability();


-- 2. Restore the old overlap constraint.

ALTER TABLE shows
    DROP CONSTRAINT IF EXISTS ex_shows_screen_overlap;

ALTER TABLE shows
    ADD CONSTRAINT ex_shows_screen_overlap
    EXCLUDE USING gist (
        screen_id WITH =,
        tstzrange(starts_at, ends_at, '[)') WITH &&
    );


-- 3. Restore original 20-minute gap function.

CREATE OR REPLACE FUNCTION public.validate_show_gap()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $function$
BEGIN
    PERFORM pg_advisory_xact_lock(
        hashtextextended('show-screen:' || NEW.screen_id::TEXT, 0)
    );

    IF EXISTS (
        SELECT 1
        FROM shows s
        WHERE s.screen_id = NEW.screen_id
          AND s.id IS DISTINCT FROM NEW.id
          AND s.starts_at < NEW.ends_at + INTERVAL '20 minutes'
          AND s.ends_at > NEW.starts_at - INTERVAL '20 minutes'
    ) THEN
        RAISE EXCEPTION
            'Minimum 20-minute gap required between shows on the same screen.';
    END IF;

    RETURN NEW;
END;
$function$;


-- 4. Restore the previous same-day operating-hours behaviour.

CREATE OR REPLACE FUNCTION public.validate_show_operating_hours()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $function$
DECLARE
    v_first_show_time TIME;
    v_closing_time TIME;
    v_timezone VARCHAR(64);
    v_is_active BOOLEAN;
    v_local_start TIMESTAMP;
    v_local_end TIMESTAMP;
BEGIN
    SELECT
        first_show_time,
        closing_time,
        timezone,
        is_active
    INTO
        v_first_show_time,
        v_closing_time,
        v_timezone,
        v_is_active
    FROM screens
    WHERE id = NEW.screen_id;

    IF NOT FOUND OR v_is_active IS NOT TRUE THEN
        RAISE EXCEPTION
            'Screen does not exist or is inactive.';
    END IF;

    v_local_start := NEW.starts_at AT TIME ZONE v_timezone;
    v_local_end := NEW.ends_at AT TIME ZONE v_timezone;

    IF v_local_start::DATE <> v_local_end::DATE THEN
        RAISE EXCEPTION
            'Show must start and finish on the same local calendar day.';
    END IF;

    IF v_local_start::TIME < v_first_show_time
       OR v_local_end::TIME > v_closing_time THEN
        RAISE EXCEPTION
            'Show must be within screen operating hours.';
    END IF;

    RETURN NEW;
END;
$function$;


-- 5. Remove cancellation columns and restore creator column name.

ALTER TABLE shows
    DROP CONSTRAINT IF EXISTS chk_shows_cancellation_state;

ALTER TABLE shows
    DROP CONSTRAINT IF EXISTS chk_shows_status;

ALTER TABLE shows
    DROP CONSTRAINT IF EXISTS shows_cancelled_by_fkey;

ALTER TABLE shows
    DROP COLUMN IF EXISTS cancelled_at,
    DROP COLUMN IF EXISTS cancelled_by,
    DROP COLUMN IF EXISTS cancellation_reason,
    DROP COLUMN IF EXISTS status;

ALTER TABLE shows
    DROP CONSTRAINT IF EXISTS shows_created_by_fkey;

ALTER TABLE shows
    RENAME COLUMN created_by TO updated_by;

ALTER TABLE shows
    ADD CONSTRAINT shows_updated_by_fkey
    FOREIGN KEY (updated_by)
    REFERENCES users(id)
    ON DELETE SET NULL;


-- 6. Restore the previous screen column name.

ALTER TABLE screens
    DROP CONSTRAINT IF EXISTS chk_screen_operating_hours;

ALTER TABLE screens
    RENAME COLUMN last_show_start_time TO closing_time;

ALTER TABLE screens
    ADD CONSTRAINT chk_screen_operating_hours
    CHECK (closing_time > first_show_time);


-- 7. Restore the previous movie schema.

ALTER TABLE movies
    DROP CONSTRAINT IF EXISTS movies_created_by_fkey;

ALTER TABLE movies
    DROP COLUMN IF EXISTS created_by;

ALTER TABLE movies
    ALTER COLUMN is_schedulable SET DEFAULT FALSE;

ALTER TABLE movies
    RENAME COLUMN poster_url TO poster_path;

ALTER TABLE movies
    RENAME COLUMN backdrop_url TO backdrop_path;

ALTER TABLE movies
    ALTER COLUMN poster_path TYPE VARCHAR(500);

ALTER TABLE movies
    ALTER COLUMN backdrop_path TYPE VARCHAR(500);

ALTER TABLE movies
    ADD COLUMN metadata_synced_at TIMESTAMPTZ;

ALTER TABLE movies
    ADD COLUMN tmdb_id BIGINT;

ALTER TABLE movies
    ADD CONSTRAINT movies_tmdb_id_positive
    CHECK (tmdb_id IS NULL OR tmdb_id > 0);

ALTER TABLE movies
    ADD CONSTRAINT movies_tmdb_id_unique
    UNIQUE (tmdb_id);