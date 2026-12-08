-- Up Migration

ALTER TABLE movies
    ADD COLUMN tmdb_id BIGINT,
    ADD COLUMN original_title VARCHAR(255),
    ADD COLUMN overview TEXT,
    ADD COLUMN tagline VARCHAR(500),
    ADD COLUMN release_date DATE,
    ADD COLUMN original_language VARCHAR(10),
    ADD COLUMN poster_path VARCHAR(500),
    ADD COLUMN backdrop_path VARCHAR(500),
    ADD COLUMN trailer_url TEXT,
    ADD COLUMN vote_average NUMERIC(3,1),
    ADD COLUMN vote_count INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN adult BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN certification VARCHAR(20),
    ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE movies
    ADD CONSTRAINT movies_tmdb_id_unique UNIQUE (tmdb_id),
    ADD CONSTRAINT movies_tmdb_id_positive
        CHECK (tmdb_id IS NULL OR tmdb_id > 0),
    ADD CONSTRAINT movies_vote_average_check
        CHECK (vote_average IS NULL OR vote_average BETWEEN 0 AND 10),
    ADD CONSTRAINT movies_vote_count_check
        CHECK (vote_count >= 0);

CREATE INDEX idx_movies_release_date
    ON movies (release_date);

CREATE INDEX idx_movies_vote_average
    ON movies (vote_average DESC);

-- Down Migration

DROP INDEX IF EXISTS idx_movies_vote_average;
DROP INDEX IF EXISTS idx_movies_release_date;

ALTER TABLE movies
    DROP CONSTRAINT IF EXISTS movies_vote_count_check,
    DROP CONSTRAINT IF EXISTS movies_vote_average_check,
    DROP CONSTRAINT IF EXISTS movies_tmdb_id_positive,
    DROP CONSTRAINT IF EXISTS movies_tmdb_id_unique;

ALTER TABLE movies
    DROP COLUMN IF EXISTS updated_at,
    DROP COLUMN IF EXISTS certification,
    DROP COLUMN IF EXISTS adult,
    DROP COLUMN IF EXISTS vote_count,
    DROP COLUMN IF EXISTS vote_average,
    DROP COLUMN IF EXISTS trailer_url,
    DROP COLUMN IF EXISTS backdrop_path,
    DROP COLUMN IF EXISTS poster_path,
    DROP COLUMN IF EXISTS original_language,
    DROP COLUMN IF EXISTS release_date,
    DROP COLUMN IF EXISTS tagline,
    DROP COLUMN IF EXISTS overview,
    DROP COLUMN IF EXISTS original_title,
    DROP COLUMN IF EXISTS tmdb_id;