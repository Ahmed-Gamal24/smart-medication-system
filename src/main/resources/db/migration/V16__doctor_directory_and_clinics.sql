-- Directory visibility is independent of clinical consent and defaults to private.
ALTER TABLE doctor_profiles ADD COLUMN directory_visible boolean NOT NULL DEFAULT false;

CREATE TABLE doctor_clinics (
    id uuid PRIMARY KEY,
    doctor_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name varchar(120) NOT NULL CHECK (length(trim(name)) > 0),
    area varchar(120) NOT NULL CHECK (length(trim(area)) > 0),
    address varchar(500) NOT NULL CHECK (length(trim(address)) > 0),
    phone varchar(40) NOT NULL CHECK (length(trim(phone)) > 0),
    latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    timezone varchar(80) NOT NULL,
    published boolean NOT NULL DEFAULT false,
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_doctor_clinics_owner ON doctor_clinics(doctor_user_id, id);
CREATE INDEX idx_doctor_clinics_published ON doctor_clinics(doctor_user_id) WHERE published;

CREATE TABLE doctor_clinic_hours (
    clinic_id uuid NOT NULL REFERENCES doctor_clinics(id) ON DELETE CASCADE,
    day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
    opens_at time NOT NULL,
    closes_at time NOT NULL,
    PRIMARY KEY (clinic_id, day_of_week),
    CHECK (opens_at <> closes_at)
);
