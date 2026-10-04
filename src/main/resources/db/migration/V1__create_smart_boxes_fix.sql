CREATE TABLE IF NOT EXISTS smart_boxes (
    id uuid PRIMARY KEY,
    patient_id uuid NOT NULL,
    device_serial varchar(255) NOT NULL,
    device_serial_number varchar(255),
    device_name varchar(255),
    firmware_version varchar(255),
    wifi_ssid varchar(255),
    is_online boolean DEFAULT false NOT NULL,
    is_paired boolean DEFAULT false NOT NULL,
    last_seen_at timestamptz,
    registered_at timestamptz DEFAULT now() NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL
);

-- If the table exists but missing columns, add them safely (nullable, no default)
ALTER TABLE smart_boxes
    ADD COLUMN IF NOT EXISTS device_serial_number varchar(255);

ALTER TABLE smart_boxes
    ADD COLUMN IF NOT EXISTS is_paired boolean DEFAULT false NOT NULL;

-- Convert existing created_at/registered_at to timestamptz if necessary
ALTER TABLE smart_boxes
    ALTER COLUMN registered_at SET DATA TYPE timestamptz USING registered_at::timestamptz;

ALTER TABLE smart_boxes
    ALTER COLUMN created_at SET DATA TYPE timestamptz USING created_at::timestamptz;

-- Populate device_serial_number from device_serial when missing
UPDATE smart_boxes
SET device_serial_number = device_serial
WHERE device_serial_number IS NULL OR trim(device_serial_number) = '';

-- Only create a unique index for device_serial_number if there are no duplicates
DO $$
BEGIN
  IF (SELECT COUNT(*) FROM (SELECT device_serial_number FROM smart_boxes GROUP BY device_serial_number HAVING COUNT(*)>1) t) = 0 THEN
    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS ux_smart_boxes_device_serial_number ON smart_boxes(device_serial_number)';
  END IF;
  -- ensure device_serial has a unique index too
  IF (SELECT COUNT(*) FROM (SELECT device_serial FROM smart_boxes GROUP BY device_serial HAVING COUNT(*)>1) t) = 0 THEN
    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS ux_smart_boxes_device_serial ON smart_boxes(device_serial)';
  END IF;
END$$;
