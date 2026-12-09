-- Public reference data is independent of login accounts and clinical consent.
CREATE TABLE directory_imports (
    id uuid PRIMARY KEY,
    source varchar(40) NOT NULL,
    dataset_url text NOT NULL,
    dataset_sha256 varchar(64) NOT NULL,
    license varchar(80) NOT NULL,
    normalization_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    imported_at timestamptz NOT NULL DEFAULT now(),
    record_count integer NOT NULL CHECK (record_count > 0)
);

CREATE TABLE directory_providers (
    id uuid PRIMARY KEY,
    name varchar(255) NOT NULL CHECK (length(trim(name)) > 0),
    specialty varchar(255) NOT NULL DEFAULT '',
    published boolean NOT NULL DEFAULT false,
    suppressed boolean NOT NULL DEFAULT false,
    suppression_reason text,
    moderated_at timestamptz,
    -- Set only after an operator verifies ownership. A linked account always takes precedence,
    -- including when it opts out of directory publication. Import never changes this link.
    linked_doctor_user_id uuid UNIQUE REFERENCES users(id) ON DELETE SET NULL,
    -- Retain the verified claim after account erasure so an import cannot republish it.
    claimed_at timestamptz,
    CHECK (linked_doctor_user_id IS NULL OR claimed_at IS NOT NULL),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE directory_locations (
    id uuid PRIMARY KEY,
    provider_id uuid NOT NULL REFERENCES directory_providers(id),
    source varchar(40) NOT NULL,
    source_id varchar(120) NOT NULL,
    source_url text NOT NULL,
    source_updated_at timestamptz,
    import_id uuid NOT NULL REFERENCES directory_imports(id),
    name varchar(255) NOT NULL CHECK (length(trim(name)) > 0),
    governorate varchar(40),
    governorate_source varchar(120) NOT NULL DEFAULT '',
    area varchar(120) NOT NULL DEFAULT '',
    address varchar(500) NOT NULL DEFAULT '',
    phone varchar(40) NOT NULL DEFAULT '',
    latitude double precision NOT NULL CHECK (latitude BETWEEN 22 AND 32),
    longitude double precision NOT NULL CHECK (longitude BETWEEN 24 AND 37),
    raw_hours text NOT NULL DEFAULT '',
    raw_specialty text NOT NULL DEFAULT '',
    active boolean NOT NULL DEFAULT true,
    UNIQUE(source, source_id)
);
CREATE INDEX idx_directory_locations_provider ON directory_locations(provider_id);
CREATE INDEX idx_directory_locations_governorate ON directory_locations(governorate) WHERE active;

-- A single read model keeps filters, branch ranking and pagination consistent for both sources.
-- Credentials and patient relationships are deliberately absent from these views.
CREATE VIEW public_directory_providers AS
SELECT u.id, u.full_name AS name, p.specialty, p.bio, false AS external
FROM users u JOIN doctor_profiles p ON p.user_id=u.id
WHERE u.role='doctor' AND u.is_active AND p.directory_visible
UNION ALL
SELECT id, name, specialty, NULL::text AS bio, true AS external
FROM directory_providers
WHERE published AND NOT suppressed AND linked_doctor_user_id IS NULL AND claimed_at IS NULL;

CREATE VIEW public_directory_clinics AS
SELECT id, doctor_user_id AS provider_id, name, governorate, area, address, phone,
       latitude, longitude, timezone, published, revision
FROM doctor_clinics WHERE published
UNION ALL
SELECT id, provider_id, name, governorate, area, address, phone,
       latitude, longitude, 'Africa/Cairo', true, 1
FROM directory_locations WHERE active;
