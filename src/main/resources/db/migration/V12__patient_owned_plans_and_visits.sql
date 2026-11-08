-- Personal plans share the existing scheduling engine, with explicit provenance.
-- A patient-entered doctor name never becomes an authenticated clinical author.
ALTER TABLE prescriptions ALTER COLUMN doctor_id DROP NOT NULL;
ALTER TABLE prescriptions ADD COLUMN source varchar(16) NOT NULL DEFAULT 'doctor';
ALTER TABLE prescriptions ADD COLUMN reported_prescriber varchar(255);
ALTER TABLE prescriptions ADD COLUMN replaces_id uuid REFERENCES prescriptions(id) ON DELETE SET NULL;
ALTER TABLE prescriptions ADD CONSTRAINT prescription_provenance CHECK (
    (source = 'doctor' AND doctor_id IS NOT NULL AND reported_prescriber IS NULL)
    OR (source = 'personal' AND doctor_id IS NULL)
);
CREATE TABLE patient_plan_commands (
    event_id uuid PRIMARY KEY,
    patient_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_hash varchar(64) NOT NULL,
    prescription_id uuid NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE
);
CREATE TABLE patient_visits (
    id uuid PRIMARY KEY,
    patient_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_id uuid NOT NULL UNIQUE,
    request_hash varchar(64) NOT NULL,
    visited_on date NOT NULL,
    reported_doctor varchar(255) NOT NULL,
    place varchar(255),
    notes varchar(4000),
    prescription_id uuid REFERENCES prescriptions(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX patient_visits_record ON patient_visits(patient_id, visited_on DESC, id);
