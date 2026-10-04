ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS message TEXT;

ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ;

UPDATE notifications
SET message = COALESCE(message, body, title)
WHERE message IS NULL;

UPDATE notifications
SET body = COALESCE(body, message, title)
WHERE body IS NULL;

UPDATE notifications
SET created_at = COALESCE(created_at, sent_at, now())
WHERE created_at IS NULL;

ALTER TABLE notifications
    ALTER COLUMN message SET NOT NULL;

ALTER TABLE notifications
    ALTER COLUMN created_at SET DEFAULT now();

ALTER TABLE notifications
    ALTER COLUMN created_at SET NOT NULL;

ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS notification_type VARCHAR;

UPDATE notifications
SET notification_type = type
WHERE notification_type IS NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_user_id
    ON notifications(user_id);
