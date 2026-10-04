-- ============================================
-- Smart Medication Assistant - PostgreSQL Schema v2
-- ============================================
-- Run this file in psql:
--   \i /path/to/smart_medication_schema_v2.sql
-- ============================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";  -- for gen_random_uuid()

-- ─────────────────────────────
--  USERS & ROLES
-- ─────────────────────────────

CREATE TABLE users (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name           VARCHAR     NOT NULL,
    email               VARCHAR     NOT NULL UNIQUE,
    phone               VARCHAR,
    password_hash       VARCHAR     NOT NULL,
    role                VARCHAR     NOT NULL CHECK (role IN ('doctor', 'patient', 'caregiver')),
    preferred_language  VARCHAR     NOT NULL DEFAULT 'ar' CHECK (preferred_language IN ('ar', 'en')),
    profile_picture_url VARCHAR,
    is_active           BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ
);

CREATE TABLE doctor_profiles (
    id              UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID    NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    specialty       VARCHAR,
    license_number  VARCHAR UNIQUE,
    hospital_name   VARCHAR,
    bio             TEXT
);

CREATE TABLE patient_profiles (
    id                      UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID    NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    date_of_birth           DATE,
    gender                  VARCHAR CHECK (gender IN ('male', 'female')),
    blood_type              VARCHAR,
    medical_history         TEXT,
    emergency_contact_name  VARCHAR,
    emergency_contact_phone VARCHAR,
    timezone                VARCHAR NOT NULL DEFAULT 'Africa/Cairo'
);

CREATE TABLE caregiver_relations (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    caregiver_user_id   UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    patient_user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    relation_type       VARCHAR     CHECK (relation_type IN ('family', 'nurse', 'other')),
    status              VARCHAR     NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'revoked')),
    can_receive_alerts  BOOLEAN     NOT NULL DEFAULT TRUE,
    linked_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    responded_at        TIMESTAMPTZ,
    UNIQUE (caregiver_user_id, patient_user_id)
);

CREATE TABLE user_devices (
    id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    fcm_token    VARCHAR     NOT NULL,
    device_type  VARCHAR     CHECK (device_type IN ('android', 'ios')),
    device_name  VARCHAR,
    is_active    BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_used_at TIMESTAMPTZ
);


-- ─────────────────────────────
--  PRESCRIPTIONS & MEDICATIONS
-- ─────────────────────────────

CREATE TABLE prescriptions (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    doctor_id   UUID        NOT NULL REFERENCES users(id),
    patient_id  UUID        NOT NULL REFERENCES users(id),
    diagnosis   VARCHAR,
    notes       TEXT,
    start_date  DATE        NOT NULL,
    end_date    DATE,
    status      VARCHAR     NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE medications (
    id                   UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
    prescription_id      UUID    NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
    drug_name            VARCHAR NOT NULL,
    dosage               VARCHAR NOT NULL,
    unit                 VARCHAR CHECK (unit IN ('mg', 'ml', 'tablet', 'drop')),
    with_food            BOOLEAN NOT NULL DEFAULT FALSE,
    meal_timing          VARCHAR CHECK (meal_timing IN ('before', 'after', 'with', 'any')),
    instructions         TEXT,
    total_days           INT     CHECK (total_days > 0),
    refill_reminder_days INT     NOT NULL DEFAULT 3 CHECK (refill_reminder_days >= 0),
    is_active            BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE medication_schedules (
    id             UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
    medication_id  UUID    NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
    scheduled_time TIME    NOT NULL,
    frequency      VARCHAR NOT NULL CHECK (frequency IN ('daily', 'specific_days', 'as_needed')),
    is_active      BOOLEAN NOT NULL DEFAULT TRUE
);

-- 1=Monday, 2=Tuesday, ..., 7=Sunday
CREATE TABLE schedule_days (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    schedule_id UUID NOT NULL REFERENCES medication_schedules(id) ON DELETE CASCADE,
    day_of_week INT  NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
    UNIQUE (schedule_id, day_of_week)
);


-- ─────────────────────────────
--  SMART BOX (IoT Hardware)
-- ─────────────────────────────

CREATE TABLE smart_boxes (
    id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id            UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_serial_number  VARCHAR     NOT NULL UNIQUE,
    device_name           VARCHAR,
    firmware_version      VARCHAR,
    wifi_ssid             VARCHAR,
    is_online             BOOLEAN     NOT NULL DEFAULT FALSE,
    last_seen_at          TIMESTAMPTZ,
    registered_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE box_compartments (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    box_id              UUID        NOT NULL REFERENCES smart_boxes(id) ON DELETE CASCADE,
    medication_id       UUID        REFERENCES medications(id) ON DELETE SET NULL,
    compartment_number  INT         NOT NULL CHECK (compartment_number > 0),
    is_locked           BOOLEAN     NOT NULL DEFAULT TRUE,
    last_opened_at      TIMESTAMPTZ,
    UNIQUE (box_id, compartment_number)
);

-- event_time  = الوقت الفعلي من RTC الخاص بالـ ESP32
-- synced_at   = وقت وصول البيانات للسيرفر
CREATE TABLE box_logs (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    compartment_id  UUID        NOT NULL REFERENCES box_compartments(id) ON DELETE CASCADE,
    event_type      VARCHAR     NOT NULL CHECK (event_type IN ('opened', 'closed', 'button_pressed', 'alert_triggered')),
    triggered_by    VARCHAR     CHECK (triggered_by IN ('hardware', 'app')),
    event_time      TIMESTAMPTZ NOT NULL,
    synced_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ─────────────────────────────
--  DOSE TRACKING
-- ─────────────────────────────

CREATE TABLE dose_records (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    medication_id   UUID        NOT NULL REFERENCES medications(id),
    patient_id      UUID        NOT NULL REFERENCES users(id),
    schedule_id     UUID        REFERENCES medication_schedules(id) ON DELETE SET NULL,
    compartment_id  UUID        REFERENCES box_compartments(id) ON DELETE SET NULL,
    scheduled_at    TIMESTAMPTZ NOT NULL,
    taken_at        TIMESTAMPTZ,
    status          VARCHAR     NOT NULL CHECK (status IN ('taken', 'missed', 'skipped', 'late')),
    confirmed_by    VARCHAR     CHECK (confirmed_by IN ('app', 'hardware')),
    notes           TEXT
);


-- ─────────────────────────────
--  NOTIFICATIONS
-- ─────────────────────────────

CREATE TABLE notifications (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    dose_record_id  UUID        REFERENCES dose_records(id) ON DELETE SET NULL,
    type            VARCHAR     NOT NULL CHECK (type IN ('reminder', 'missed_dose', 'caregiver_alert', 'refill', 'system')),
    title           VARCHAR     NOT NULL,
    body            TEXT,
    is_read         BOOLEAN     NOT NULL DEFAULT FALSE,
    sent_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    read_at         TIMESTAMPTZ
);


-- ─────────────────────────────
--  REPORTS & AI INSIGHTS
-- ─────────────────────────────

CREATE TABLE adherence_reports (
    id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id            UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    prescription_id       UUID        REFERENCES prescriptions(id) ON DELETE SET NULL,
    report_date           DATE        NOT NULL,
    adherence_percentage  FLOAT       NOT NULL CHECK (adherence_percentage BETWEEN 0 AND 100),
    ai_insights           TEXT,
    generated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ─────────────────────────────
--  INDEXES
-- ─────────────────────────────

-- users
CREATE INDEX idx_users_email    ON users(email);
CREATE INDEX idx_users_role     ON users(role);

-- prescriptions
CREATE INDEX idx_prescriptions_doctor_id  ON prescriptions(doctor_id);
CREATE INDEX idx_prescriptions_patient_id ON prescriptions(patient_id);
CREATE INDEX idx_prescriptions_status     ON prescriptions(status);

-- medications
CREATE INDEX idx_medications_prescription_id ON medications(prescription_id);

-- medication_schedules
CREATE INDEX idx_schedules_medication_id ON medication_schedules(medication_id);

-- schedule_days
CREATE INDEX idx_schedule_days_schedule_id ON schedule_days(schedule_id);

-- dose_records
CREATE INDEX idx_dose_records_patient_id   ON dose_records(patient_id);
CREATE INDEX idx_dose_records_scheduled_at ON dose_records(scheduled_at);
CREATE INDEX idx_dose_records_status       ON dose_records(status);

-- notifications
CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_is_read ON notifications(is_read);

-- box_logs
CREATE INDEX idx_box_logs_compartment_id ON box_logs(compartment_id);
CREATE INDEX idx_box_logs_event_time     ON box_logs(event_time);

-- caregiver_relations
CREATE INDEX idx_caregiver_relations_patient_id   ON caregiver_relations(patient_user_id);
CREATE INDEX idx_caregiver_relations_caregiver_id ON caregiver_relations(caregiver_user_id);

-- user_devices
CREATE INDEX idx_user_devices_user_id ON user_devices(user_id);

