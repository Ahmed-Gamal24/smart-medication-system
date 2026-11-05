-- Keep legacy relationship values and support the first mobile version's choices.
ALTER TABLE public.caregiver_relations
    DROP CONSTRAINT caregiver_relations_relation_type_check;
ALTER TABLE public.caregiver_relations
    ADD CONSTRAINT caregiver_relations_relation_type_check
    CHECK (relation_type IN ('family', 'friend', 'caregiver', 'nurse', 'other'));
