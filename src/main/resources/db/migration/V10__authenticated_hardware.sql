ALTER TABLE public.smart_boxes ADD COLUMN previous_serial character varying(255);

CREATE TABLE public.hardware_assets (
    id uuid PRIMARY KEY,
    serial character varying(96) UNIQUE NOT NULL,
    token_hash character varying(64) UNIQUE NOT NULL,
    token_version bigint DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    paired_box_id uuid UNIQUE REFERENCES public.smart_boxes(id) ON DELETE SET NULL,
    pairing_revision bigint DEFAULT 0 NOT NULL,
    pairing_ticket_hash character varying(64),
    pairing_expires_at timestamp with time zone,
    provisioned_at timestamp with time zone DEFAULT now() NOT NULL,
    last_seen_at timestamp with time zone,
    firmware_version character varying(255),
    wifi_ssid character varying(255)
);
CREATE TABLE public.hardware_events (
    asset_id uuid NOT NULL REFERENCES public.hardware_assets(id) ON DELETE CASCADE,
    event_id uuid NOT NULL,
    box_id uuid NOT NULL REFERENCES public.smart_boxes(id) ON DELETE CASCADE,
    request_hash character varying(64) NOT NULL,
    log_id uuid REFERENCES public.box_logs(id) ON DELETE SET NULL,
    received_at timestamp with time zone DEFAULT now() NOT NULL,
    PRIMARY KEY(asset_id,event_id)
);
CREATE FUNCTION public.clear_hardware_pairing() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.paired_box_id IS NOT NULL AND NEW.paired_box_id IS NULL THEN
        NEW.pairing_revision := OLD.pairing_revision + 1;
        NEW.pairing_ticket_hash := NULL;
        NEW.pairing_expires_at := NULL;
        NEW.wifi_ssid := NULL;
        NEW.last_seen_at := NULL;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER clear_hardware_pairing BEFORE UPDATE OF paired_box_id ON public.hardware_assets
    FOR EACH ROW EXECUTE FUNCTION public.clear_hardware_pairing();
-- A legacy client flag is not proof of possession of a provisioned device credential.
UPDATE public.smart_boxes SET is_paired=false,is_online=false;
