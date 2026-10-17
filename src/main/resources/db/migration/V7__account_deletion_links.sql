ALTER TABLE public.account_action_tokens DROP CONSTRAINT account_action_tokens_purpose_check;
ALTER TABLE public.account_action_tokens ADD CONSTRAINT account_action_tokens_purpose_check
    CHECK (purpose IN ('verify_email','reset_password','change_email','delete_account'));
