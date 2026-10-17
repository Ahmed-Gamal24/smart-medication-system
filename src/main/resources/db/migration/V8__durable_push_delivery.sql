CREATE TABLE public.push_registrations (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    session_id uuid NOT NULL REFERENCES public.auth_sessions(id) ON DELETE CASCADE,
    token_hash character varying(64) UNIQUE NOT NULL,
    token_ciphertext text NOT NULL,
    platform character varying(10) NOT NULL CHECK (platform IN ('android','ios')),
    is_active boolean DEFAULT true NOT NULL,
    bound_at timestamp with time zone DEFAULT now() NOT NULL,
    last_used_at timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX idx_push_registrations_user ON public.push_registrations(user_id);
CREATE INDEX idx_push_registrations_session ON public.push_registrations(session_id);
CREATE TABLE public.push_jobs (
    id uuid PRIMARY KEY,
    notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
    registration_id uuid NOT NULL REFERENCES public.push_registrations(id) ON DELETE CASCADE,
    state character varying(30) DEFAULT 'pending' NOT NULL CHECK
        (state IN ('pending','sending','awaiting_receipt','checking_receipt','sent','failed','cancelled')),
    attempts integer DEFAULT 0 NOT NULL,
    receipt_attempts integer DEFAULT 0 NOT NULL,
    next_attempt_at timestamp with time zone DEFAULT now() NOT NULL,
    lease_id uuid,
    locked_until timestamp with time zone,
    ticket_id character varying(255),
    accepted_at timestamp with time zone,
    expires_at timestamp with time zone NOT NULL,
    error_code character varying(100),
    UNIQUE (notification_id,registration_id)
);
CREATE INDEX idx_push_jobs_due ON public.push_jobs(state,next_attempt_at);
