-- Scheduling starts at adoption; legacy manually entered history is preserved separately.
ALTER TABLE public.medication_schedules ADD COLUMN planning_starts_at timestamp with time zone DEFAULT now() NOT NULL;

CREATE TABLE public.dose_occurrences (
    id uuid PRIMARY KEY,
    patient_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    prescription_id uuid NOT NULL REFERENCES public.prescriptions(id) ON DELETE CASCADE,
    medication_id uuid NOT NULL REFERENCES public.medications(id) ON DELETE CASCADE,
    schedule_id uuid NOT NULL REFERENCES public.medication_schedules(id) ON DELETE CASCADE,
    local_date date NOT NULL,
    scheduled_at timestamp with time zone NOT NULL,
    timezone character varying(255) NOT NULL,
    drug_name character varying(255) NOT NULL,
    dosage character varying(255) NOT NULL,
    instructions text,
    status character varying(20) DEFAULT 'pending' NOT NULL
        CHECK (status IN ('pending', 'taken', 'late', 'missed', 'skipped', 'cancelled')),
    taken_at timestamp with time zone,
    dose_record_id uuid UNIQUE REFERENCES public.dose_records(id) ON DELETE RESTRICT,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    UNIQUE (schedule_id, local_date)
);
CREATE INDEX idx_dose_occurrences_patient_date ON public.dose_occurrences(patient_id, local_date, scheduled_at);
CREATE INDEX idx_dose_occurrences_pending ON public.dose_occurrences(status, scheduled_at);

CREATE TABLE public.dose_confirmations (
    event_id uuid PRIMARY KEY,
    patient_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    occurrence_id uuid NOT NULL REFERENCES public.dose_occurrences(id) ON DELETE CASCADE,
    request_hash character varying(64) NOT NULL,
    response jsonb NOT NULL,
    received_at timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.dose_notification_events (
    occurrence_id uuid NOT NULL REFERENCES public.dose_occurrences(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    kind character varying(30) NOT NULL,
    notification_id uuid NOT NULL UNIQUE REFERENCES public.notifications(id) ON DELETE CASCADE,
    PRIMARY KEY (occurrence_id, user_id, kind)
);
