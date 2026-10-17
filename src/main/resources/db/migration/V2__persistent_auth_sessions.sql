ALTER TABLE public.users ADD COLUMN security_version bigint DEFAULT 0 NOT NULL;

CREATE TABLE public.auth_sessions (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    security_version bigint NOT NULL,
    created_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    CONSTRAINT auth_sessions_expiry_check CHECK (expires_at > created_at)
);
CREATE INDEX idx_auth_sessions_user_id ON public.auth_sessions(user_id);
CREATE INDEX idx_auth_sessions_expires_at ON public.auth_sessions(expires_at);

CREATE TABLE public.refresh_tokens (
    token_hash character varying(64) PRIMARY KEY,
    session_id uuid NOT NULL REFERENCES public.auth_sessions(id) ON DELETE CASCADE,
    issued_at timestamp with time zone NOT NULL,
    consumed_at timestamp with time zone
);
CREATE INDEX idx_refresh_tokens_session_id ON public.refresh_tokens(session_id);
