-- A doctor's prescription is a clinical record, not consent to receive reminders.
ALTER TABLE public.prescriptions
    ADD COLUMN reminders_enabled boolean NOT NULL DEFAULT false,
    ADD COLUMN reminders_enabled_at timestamp with time zone;

-- Personal plans were explicitly created by patients as medication reminders.
UPDATE public.prescriptions SET reminders_enabled = true WHERE source = 'personal';

-- Preserve completed history; do not manufacture missed doses for unselected courses.
UPDATE public.dose_occurrences o SET status = 'cancelled'
FROM public.prescriptions p
WHERE p.id = o.prescription_id AND NOT p.reminders_enabled AND o.status = 'pending';

UPDATE public.push_jobs j SET state = 'cancelled', error_code = 'PrescriptionRemindersDisabled', locked_until = NULL
WHERE j.state NOT IN ('sent', 'failed', 'cancelled') AND EXISTS (
    SELECT 1 FROM public.dose_notification_events e
    JOIN public.dose_occurrences o ON o.id = e.occurrence_id
    JOIN public.prescriptions p ON p.id = o.prescription_id
    WHERE e.notification_id = j.notification_id AND NOT p.reminders_enabled
);
