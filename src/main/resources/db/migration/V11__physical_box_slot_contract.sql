ALTER TABLE public.hardware_assets ADD COLUMN slot_count integer
    CHECK (slot_count BETWEEN 1 AND 64);
-- No records are discarded to hide ambiguous legacy slot assignments.
ALTER TABLE public.box_compartments ADD CONSTRAINT uq_box_compartment_position UNIQUE(box_id,compartment_number);
