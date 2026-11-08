-- Capture committed clinical state, including legacy child writes, once per distinct state.
-- Existing rows begin with a migration baseline; earlier versions are not reconstructed.
CREATE TABLE treatment_versions (
    prescription_id uuid NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
    revision integer NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
    baseline boolean NOT NULL DEFAULT false,
    snapshot jsonb NOT NULL,
    PRIMARY KEY(prescription_id, revision)
);
CREATE FUNCTION capture_treatment_version(target uuid, is_baseline boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE content jsonb; previous jsonb; next_revision integer; actor uuid;
BEGIN
    -- Serializes child edits with their snapshots without changing historical snapshots.
    PERFORM id FROM prescriptions WHERE id=target FOR UPDATE;
    IF NOT FOUND THEN RETURN; END IF;
    SELECT jsonb_build_object(
      'id',p.id,'patientId',p.patient_id,'patientName',u.full_name,
      'doctorId',p.doctor_id,'doctorName',d.full_name,'diagnosis',p.diagnosis,'notes',p.notes,
      'startDate',p.start_date,'endDate',p.end_date,'status',p.status,'source',p.source,
      'reportedPrescriber',p.reported_prescriber,'replacesId',p.replaces_id,
      'timezone',coalesce(z.timezone,'Africa/Cairo'),
      'medications',coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id',m.id,'drugName',m.drug_name,'dosage',m.dosage,'instructions',m.instructions,
        'totalDays',m.total_days,'active',m.is_active,'assignable',false,
        'schedules',coalesce((SELECT jsonb_agg(jsonb_build_object(
          'id',s.id,'time',s.scheduled_time,'frequency',s.frequency,'active',s.is_active,
          'days',coalesce((SELECT jsonb_agg(day_of_week ORDER BY day_of_week) FROM schedule_days WHERE schedule_id=s.id),'[]'::jsonb)
        ) ORDER BY s.scheduled_time,s.id) FROM medication_schedules s WHERE s.medication_id=m.id),'[]'::jsonb)
      ) ORDER BY m.created_at,m.id) FROM medications m WHERE m.prescription_id=p.id),'[]'::jsonb)
    ) INTO content FROM prescriptions p JOIN users u ON u.id=p.patient_id
      LEFT JOIN users d ON d.id=p.doctor_id LEFT JOIN patient_profiles z ON z.user_id=p.patient_id WHERE p.id=target;
    SELECT snapshot, revision+1 INTO previous,next_revision FROM treatment_versions WHERE prescription_id=target ORDER BY revision DESC LIMIT 1;
    IF previous IS NOT DISTINCT FROM content THEN RETURN; END IF;
    actor := nullif(current_setting('app.clinical_actor',true),'')::uuid;
    INSERT INTO treatment_versions(prescription_id,revision,actor_id,baseline,snapshot)
      VALUES(target,coalesce(next_revision,1),actor,is_baseline,content);
END;
$$;
CREATE FUNCTION capture_changed_treatment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent uuid; child uuid;
BEGIN
    IF TG_TABLE_NAME='prescriptions' THEN
      parent:=coalesce(NEW.id,OLD.id);
    ELSIF TG_TABLE_NAME='medications' THEN
      parent:=coalesce(NEW.prescription_id,OLD.prescription_id);
    ELSIF TG_TABLE_NAME='medication_schedules' THEN
      child:=coalesce(NEW.medication_id,OLD.medication_id);
      SELECT prescription_id INTO parent FROM medications WHERE id=child;
    ELSE
      child:=coalesce(NEW.schedule_id,OLD.schedule_id);
      SELECT m.prescription_id INTO parent FROM medication_schedules s JOIN medications m ON m.id=s.medication_id WHERE s.id=child;
    END IF;
    IF parent IS NOT NULL THEN PERFORM capture_treatment_version(parent); END IF;
    RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER treatment_parent_version AFTER INSERT OR UPDATE OR DELETE ON prescriptions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION capture_changed_treatment();
CREATE CONSTRAINT TRIGGER treatment_drug_version AFTER INSERT OR UPDATE OR DELETE ON medications DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION capture_changed_treatment();
CREATE CONSTRAINT TRIGGER treatment_schedule_version AFTER INSERT OR UPDATE OR DELETE ON medication_schedules DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION capture_changed_treatment();
CREATE CONSTRAINT TRIGGER treatment_day_version AFTER INSERT OR UPDATE OR DELETE ON schedule_days DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION capture_changed_treatment();
DO $$ DECLARE item record; BEGIN
  FOR item IN SELECT id FROM prescriptions LOOP PERFORM capture_treatment_version(item.id,true); END LOOP;
END $$;
