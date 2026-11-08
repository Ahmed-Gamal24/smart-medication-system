ALTER TABLE public.users ADD COLUMN email_verified boolean DEFAULT false NOT NULL;

CREATE TABLE public.account_action_tokens (
    token_hash character varying(64) PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    purpose character varying(30) NOT NULL CHECK (purpose IN ('verify_email', 'reset_password', 'change_email')),
    target_email character varying(255) NOT NULL,
    security_version bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    consumed_at timestamp with time zone
);
CREATE INDEX idx_account_action_tokens_user ON public.account_action_tokens(user_id, purpose);
CREATE INDEX idx_account_action_tokens_expiry ON public.account_action_tokens(expires_at);

CREATE TABLE public.outbound_emails (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    purpose character varying(30) NOT NULL,
    recipient character varying(255) NOT NULL,
    subject character varying(255) NOT NULL,
    body_ciphertext text NOT NULL,
    state character varying(20) DEFAULT 'pending' NOT NULL
        CHECK (state IN ('pending', 'sending', 'sent', 'failed', 'cancelled')),
    attempts integer DEFAULT 0 NOT NULL,
    next_attempt_at timestamp with time zone DEFAULT now() NOT NULL,
    lease_id uuid,
    locked_until timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    sent_at timestamp with time zone,
    error_code character varying(100)
);
CREATE INDEX idx_outbound_emails_due ON public.outbound_emails(state, next_attempt_at);

CREATE TABLE public.request_rate_limits (
    bucket_hash character varying(64) PRIMARY KEY,
    window_started_at timestamp with time zone NOT NULL,
    attempts integer NOT NULL
);
