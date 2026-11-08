ALTER TABLE public.users DROP CONSTRAINT users_role_check;
ALTER TABLE public.users ADD CONSTRAINT users_role_check
    CHECK (role IN ('patient', 'caregiver', 'doctor_pending', 'doctor', 'admin'));

CREATE TABLE public.audit_events (
    id uuid PRIMARY KEY,
    actor_user_id uuid,
    target_user_id uuid,
    event_type character varying(100) NOT NULL,
    occurred_at timestamp with time zone DEFAULT now() NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL
);
CREATE INDEX idx_audit_events_occurred_at ON public.audit_events(occurred_at DESC);
CREATE INDEX idx_audit_events_target ON public.audit_events(target_user_id);

CREATE TABLE public.doctor_applications (
    id uuid PRIMARY KEY,
    applicant_user_id uuid NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
    license_number character varying(255) NOT NULL,
    specialty character varying(255) NOT NULL,
    hospital_name character varying(255),
    bio text,
    status character varying(20) DEFAULT 'pending' NOT NULL
        CHECK (status IN ('pending', 'approved', 'rejected')),
    submitted_at timestamp with time zone DEFAULT now() NOT NULL,
    reviewed_at timestamp with time zone,
    reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
    review_reason character varying(1000),
    revision integer DEFAULT 0 NOT NULL
);
CREATE INDEX idx_doctor_applications_status ON public.doctor_applications(status, submitted_at);

CREATE TABLE public.doctor_patient_relations (
    id uuid PRIMARY KEY,
    doctor_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    patient_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    status character varying(20) DEFAULT 'pending' NOT NULL
        CHECK (status IN ('pending', 'accepted', 'rejected', 'revoked')),
    requested_at timestamp with time zone DEFAULT now() NOT NULL,
    responded_at timestamp with time zone,
    UNIQUE (doctor_user_id, patient_user_id),
    CHECK (doctor_user_id <> patient_user_id)
);
CREATE INDEX idx_doctor_patient_relations_patient ON public.doctor_patient_relations(patient_user_id, status);

-- Legacy doctor roles and links were granted without the new approval checks.
-- Preserve the records, but require an operator and the patient to confirm access.
INSERT INTO public.doctor_applications(id, applicant_user_id, license_number, specialty, hospital_name, bio)
SELECT gen_random_uuid(), u.id, coalesce(d.license_number, 'verification-required'),
       coalesce(d.specialty, 'verification-required'), d.hospital_name, d.bio
FROM public.users u LEFT JOIN public.doctor_profiles d ON d.user_id = u.id
WHERE u.role = 'doctor';

INSERT INTO public.doctor_patient_relations(id, doctor_user_id, patient_user_id)
SELECT gen_random_uuid(), doctor_id, patient_id FROM public.prescriptions
WHERE doctor_id <> patient_id GROUP BY doctor_id, patient_id;

UPDATE public.users SET role = 'doctor_pending', security_version = security_version + 1 WHERE role = 'doctor';
UPDATE public.auth_sessions SET revoked_at = now() WHERE user_id IN (
    SELECT applicant_user_id FROM public.doctor_applications
);
UPDATE public.caregiver_relations
SET status = 'pending', can_receive_alerts = false, responded_at = NULL WHERE status = 'accepted';
