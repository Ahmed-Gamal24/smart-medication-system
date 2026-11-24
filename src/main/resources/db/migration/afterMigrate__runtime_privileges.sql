-- Production bootstrap provisions this fixed role. Development/tests need no role setup.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'medication_runtime') THEN
        GRANT USAGE ON SCHEMA public TO medication_runtime;
        GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO medication_runtime;
        GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO medication_runtime;
        REVOKE INSERT, UPDATE, DELETE ON public.directory_imports, public.directory_providers, public.directory_locations FROM medication_runtime;
        REVOKE ALL ON public.flyway_schema_history FROM medication_runtime;
        REVOKE UPDATE, DELETE ON public.audit_events FROM medication_runtime;
    END IF;
END;
$$;
