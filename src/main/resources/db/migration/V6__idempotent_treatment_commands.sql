CREATE TABLE public.treatment_commands (
    event_id uuid PRIMARY KEY,
    doctor_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    request_hash character varying(64) NOT NULL,
    response jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);
