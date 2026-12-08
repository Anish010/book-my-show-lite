-- Up Migration

-- Store actual poster and backdrop image data.
ALTER TABLE movies
ADD COLUMN poster_image BYTEA,
ADD COLUMN poster_mime_type VARCHAR(50),
ADD COLUMN backdrop_image BYTEA,
ADD COLUMN backdrop_mime_type VARCHAR(50);

-- Down Migration
ALTER TABLE movies
DROP COLUMN IF EXISTS poster_image,
DROP COLUMN IF EXISTS poster_mime_type,
DROP COLUMN IF EXISTS backdrop_image,
DROP COLUMN IF EXISTS backdrop_mime_type;