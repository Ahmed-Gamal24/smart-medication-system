-- Request notifications are independent of medication reminders and medical-record consent.
ALTER TABLE notifications DROP CONSTRAINT notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check CHECK
    (type IN ('reminder','missed_dose','caregiver_alert','refill','system','doctor_request'));
ALTER TABLE notifications ADD COLUMN doctor_relation_id uuid REFERENCES doctor_patient_relations(id) ON DELETE CASCADE;
ALTER TABLE notifications ADD COLUMN relation_requested_at timestamptz;
ALTER TABLE notifications ADD CONSTRAINT notifications_doctor_request_reference CHECK
    (type <> 'doctor_request' OR (doctor_relation_id IS NOT NULL AND relation_requested_at IS NOT NULL));
CREATE UNIQUE INDEX idx_notifications_doctor_request ON notifications(doctor_relation_id, relation_requested_at)
    WHERE type='doctor_request';
ALTER TABLE push_registrations ADD COLUMN medication_enabled boolean NOT NULL DEFAULT true;
-- Preserve pending requests across the upgrade, including those created before notifications existed.
INSERT INTO notifications(id,user_id,type,title,body,message,doctor_relation_id,relation_requested_at,created_at,sent_at)
SELECT gen_random_uuid(),r.patient_user_id,'doctor_request',
    CASE WHEN p.preferred_language='ar' THEN 'طلب مشاركة من طبيب' ELSE 'Doctor access request' END,
    CASE WHEN p.preferred_language='ar' THEN 'لديك طلب مشاركة معلّق. راجع هوية الطبيب قبل قبول مشاركة سجلك.'
        ELSE 'You have a pending request. Review the doctor before accepting record sharing.' END,
    'Pending doctor access request',r.id,r.requested_at,now(),now()
FROM doctor_patient_relations r JOIN users d ON d.id=r.doctor_user_id JOIN users p ON p.id=r.patient_user_id
WHERE r.status='pending' AND d.role='doctor' AND d.is_active AND p.is_active;
