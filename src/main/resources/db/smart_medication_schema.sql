--
-- PostgreSQL database dump
--

\restrict HNz1rtT8wfv3WVhulbwB0r0igtzy49CR7b3lBpt0jvTZR9TG48Qushb3KmFczSW

-- Dumped from database version 14.24 (Ubuntu 14.24-0ubuntu0.22.04.1)
-- Dumped by pg_dump version 14.24 (Ubuntu 14.24-0ubuntu0.22.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


SET default_table_access_method = heap;

--
-- Name: adherence_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.adherence_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    patient_id uuid NOT NULL,
    prescription_id uuid,
    report_date date NOT NULL,
    adherence_percentage double precision NOT NULL,
    ai_insights text,
    generated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT adherence_reports_adherence_percentage_check CHECK (((adherence_percentage >= (0)::double precision) AND (adherence_percentage <= (100)::double precision)))
);


--
-- Name: box_compartments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.box_compartments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    box_id uuid NOT NULL,
    medication_id uuid,
    compartment_number integer NOT NULL,
    is_locked boolean DEFAULT true NOT NULL,
    last_opened_at timestamp with time zone,
    CONSTRAINT box_compartments_compartment_number_check CHECK ((compartment_number > 0))
);


--
-- Name: box_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.box_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    compartment_id uuid NOT NULL,
    event_type character varying NOT NULL,
    triggered_by character varying,
    event_time timestamp with time zone NOT NULL,
    synced_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT box_logs_event_type_check CHECK (((event_type)::text = ANY ((ARRAY['opened'::character varying, 'closed'::character varying, 'button_pressed'::character varying, 'alert_triggered'::character varying])::text[]))),
    CONSTRAINT box_logs_triggered_by_check CHECK (((triggered_by)::text = ANY ((ARRAY['hardware'::character varying, 'app'::character varying])::text[])))
);


--
-- Name: caregiver_relations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.caregiver_relations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    caregiver_user_id uuid NOT NULL,
    patient_user_id uuid NOT NULL,
    relation_type character varying(255),
    status character varying(255) DEFAULT 'pending'::character varying NOT NULL,
    can_receive_alerts boolean DEFAULT true NOT NULL,
    linked_at timestamp with time zone DEFAULT now() NOT NULL,
    responded_at timestamp with time zone,
    CONSTRAINT caregiver_relations_relation_type_check CHECK (((relation_type)::text = ANY (ARRAY[('family'::character varying)::text, ('nurse'::character varying)::text, ('other'::character varying)::text]))),
    CONSTRAINT caregiver_relations_status_check CHECK (((status)::text = ANY (ARRAY[('pending'::character varying)::text, ('accepted'::character varying)::text, ('rejected'::character varying)::text, ('revoked'::character varying)::text])))
);


--
-- Name: compartment_doses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.compartment_doses (
    id uuid NOT NULL,
    status character varying(255) NOT NULL,
    compartment_id uuid NOT NULL,
    dose_id uuid NOT NULL
);


--
-- Name: compartments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.compartments (
    id uuid NOT NULL,
    compartment_number integer NOT NULL,
    medication_id uuid,
    smart_box_id uuid NOT NULL
);


--
-- Name: doctor_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.doctor_profiles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    specialty character varying(255),
    license_number character varying(255),
    hospital_name character varying(255),
    bio text
);


--
-- Name: dose_records; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dose_records (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    medication_id uuid NOT NULL,
    patient_id uuid NOT NULL,
    schedule_id uuid,
    compartment_id uuid,
    scheduled_at timestamp with time zone NOT NULL,
    taken_at timestamp with time zone,
    status character varying NOT NULL,
    confirmed_by character varying,
    notes text,
    CONSTRAINT dose_records_confirmed_by_check CHECK (((confirmed_by)::text = ANY ((ARRAY['app'::character varying, 'hardware'::character varying])::text[]))),
    CONSTRAINT dose_records_status_check CHECK (((status)::text = ANY ((ARRAY['taken'::character varying, 'missed'::character varying, 'skipped'::character varying, 'late'::character varying])::text[])))
);


--
-- Name: doses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.doses (
    id uuid NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    recorded_at timestamp(6) without time zone,
    scheduled_date date NOT NULL,
    status character varying(255) NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL,
    medication_id uuid NOT NULL,
    recorded_by uuid
);


--
-- Name: medication_schedules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.medication_schedules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    medication_id uuid NOT NULL,
    scheduled_time time without time zone NOT NULL,
    frequency character varying(255) NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    days_of_week text,
    updated_at timestamp(6) without time zone NOT NULL,
    CONSTRAINT medication_schedules_frequency_check CHECK (((frequency)::text = ANY (ARRAY[('daily'::character varying)::text, ('specific_days'::character varying)::text, ('as_needed'::character varying)::text])))
);


--
-- Name: medications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.medications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    prescription_id uuid NOT NULL,
    drug_name character varying(255) NOT NULL,
    dosage character varying(255) NOT NULL,
    unit character varying(255),
    with_food boolean DEFAULT false NOT NULL,
    meal_timing character varying(255),
    instructions text,
    total_days integer,
    refill_reminder_days integer DEFAULT 3 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL,
    CONSTRAINT medications_meal_timing_check CHECK (((meal_timing)::text = ANY (ARRAY[('before'::character varying)::text, ('after'::character varying)::text, ('with'::character varying)::text, ('any'::character varying)::text]))),
    CONSTRAINT medications_refill_reminder_days_check CHECK ((refill_reminder_days >= 0)),
    CONSTRAINT medications_total_days_check CHECK ((total_days > 0)),
    CONSTRAINT medications_unit_check CHECK (((unit)::text = ANY (ARRAY[('mg'::character varying)::text, ('ml'::character varying)::text, ('tablet'::character varying)::text, ('drop'::character varying)::text])))
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    dose_record_id uuid,
    type character varying NOT NULL,
    title character varying(255) NOT NULL,
    body text,
    is_read boolean DEFAULT false NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL,
    read_at timestamp with time zone,
    created_at timestamp(6) with time zone NOT NULL,
    message character varying(255) NOT NULL,
    notification_type character varying(255),
    CONSTRAINT notifications_type_check CHECK (((type)::text = ANY ((ARRAY['reminder'::character varying, 'missed_dose'::character varying, 'caregiver_alert'::character varying, 'refill'::character varying, 'system'::character varying])::text[])))
);


--
-- Name: patient_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.patient_profiles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    date_of_birth date,
    gender character varying(20),
    blood_type character varying(50),
    medical_history text,
    emergency_contact_name character varying(255),
    emergency_contact_phone character varying(255),
    timezone character varying(255) DEFAULT 'Africa/Cairo'::character varying NOT NULL,
    CONSTRAINT patient_profiles_gender_check CHECK (((gender)::text = ANY (ARRAY[('male'::character varying)::text, ('female'::character varying)::text])))
);


--
-- Name: prescriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prescriptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    doctor_id uuid NOT NULL,
    patient_id uuid NOT NULL,
    diagnosis character varying(255),
    notes text,
    start_date date NOT NULL,
    end_date date,
    status character varying(255) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT prescriptions_status_check CHECK (((status)::text = ANY (ARRAY[('active'::character varying)::text, ('completed'::character varying)::text, ('cancelled'::character varying)::text])))
);


--
-- Name: schedule_days; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schedule_days (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    schedule_id uuid NOT NULL,
    day_of_week integer NOT NULL,
    CONSTRAINT schedule_days_day_of_week_check CHECK (((day_of_week >= 1) AND (day_of_week <= 7)))
);


--
-- Name: smart_boxes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.smart_boxes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    patient_id uuid NOT NULL,
    device_serial_number character varying NOT NULL,
    device_name character varying(255),
    firmware_version character varying(255),
    wifi_ssid character varying,
    is_online boolean DEFAULT false NOT NULL,
    last_seen_at timestamp with time zone,
    registered_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone NOT NULL,
    device_serial character varying(255) NOT NULL,
    is_paired boolean NOT NULL,
    last_sync timestamp(6) with time zone,
    pairing_code character varying(255)
);


--
-- Name: user_devices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_devices (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    fcm_token character varying NOT NULL,
    device_type character varying,
    device_name character varying,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_used_at timestamp with time zone,
    CONSTRAINT user_devices_device_type_check CHECK (((device_type)::text = ANY ((ARRAY['android'::character varying, 'ios'::character varying])::text[])))
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    full_name character varying(255) NOT NULL,
    email character varying(255) NOT NULL,
    phone character varying(255),
    password_hash character varying(255) NOT NULL,
    role character varying(255) NOT NULL,
    preferred_language character varying(255) DEFAULT 'ar'::character varying NOT NULL,
    profile_picture_url character varying(255),
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone,
    CONSTRAINT users_preferred_language_check CHECK (((preferred_language)::text = ANY (ARRAY[('ar'::character varying)::text, ('en'::character varying)::text]))),
    CONSTRAINT users_role_check CHECK (((role)::text = ANY (ARRAY[('doctor'::character varying)::text, ('patient'::character varying)::text, ('caregiver'::character varying)::text])))
);


--
-- Name: adherence_reports adherence_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.adherence_reports
    ADD CONSTRAINT adherence_reports_pkey PRIMARY KEY (id);


--
-- Name: box_compartments box_compartments_box_id_compartment_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.box_compartments
    ADD CONSTRAINT box_compartments_box_id_compartment_number_key UNIQUE (box_id, compartment_number);


--
-- Name: box_compartments box_compartments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.box_compartments
    ADD CONSTRAINT box_compartments_pkey PRIMARY KEY (id);


--
-- Name: box_logs box_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.box_logs
    ADD CONSTRAINT box_logs_pkey PRIMARY KEY (id);


--
-- Name: caregiver_relations caregiver_relations_caregiver_user_id_patient_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.caregiver_relations
    ADD CONSTRAINT caregiver_relations_caregiver_user_id_patient_user_id_key UNIQUE (caregiver_user_id, patient_user_id);


--
-- Name: caregiver_relations caregiver_relations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.caregiver_relations
    ADD CONSTRAINT caregiver_relations_pkey PRIMARY KEY (id);


--
-- Name: compartment_doses compartment_doses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.compartment_doses
    ADD CONSTRAINT compartment_doses_pkey PRIMARY KEY (id);


--
-- Name: compartments compartments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.compartments
    ADD CONSTRAINT compartments_pkey PRIMARY KEY (id);


--
-- Name: doctor_profiles doctor_profiles_license_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doctor_profiles
    ADD CONSTRAINT doctor_profiles_license_number_key UNIQUE (license_number);


--
-- Name: doctor_profiles doctor_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doctor_profiles
    ADD CONSTRAINT doctor_profiles_pkey PRIMARY KEY (id);


--
-- Name: doctor_profiles doctor_profiles_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doctor_profiles
    ADD CONSTRAINT doctor_profiles_user_id_key UNIQUE (user_id);


--
-- Name: dose_records dose_records_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dose_records
    ADD CONSTRAINT dose_records_pkey PRIMARY KEY (id);


--
-- Name: doses doses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doses
    ADD CONSTRAINT doses_pkey PRIMARY KEY (id);


--
-- Name: medication_schedules medication_schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medication_schedules
    ADD CONSTRAINT medication_schedules_pkey PRIMARY KEY (id);


--
-- Name: medications medications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medications
    ADD CONSTRAINT medications_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: patient_profiles patient_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.patient_profiles
    ADD CONSTRAINT patient_profiles_pkey PRIMARY KEY (id);


--
-- Name: patient_profiles patient_profiles_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.patient_profiles
    ADD CONSTRAINT patient_profiles_user_id_key UNIQUE (user_id);


--
-- Name: prescriptions prescriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prescriptions
    ADD CONSTRAINT prescriptions_pkey PRIMARY KEY (id);


--
-- Name: schedule_days schedule_days_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedule_days
    ADD CONSTRAINT schedule_days_pkey PRIMARY KEY (id);


--
-- Name: schedule_days schedule_days_schedule_id_day_of_week_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedule_days
    ADD CONSTRAINT schedule_days_schedule_id_day_of_week_key UNIQUE (schedule_id, day_of_week);


--
-- Name: smart_boxes smart_boxes_device_serial_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.smart_boxes
    ADD CONSTRAINT smart_boxes_device_serial_number_key UNIQUE (device_serial_number);


--
-- Name: smart_boxes smart_boxes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.smart_boxes
    ADD CONSTRAINT smart_boxes_pkey PRIMARY KEY (id);


--
-- Name: caregiver_relations ukj2kpdgkhq23f3cao6y8jnn5uk; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.caregiver_relations
    ADD CONSTRAINT ukj2kpdgkhq23f3cao6y8jnn5uk UNIQUE (caregiver_user_id, patient_user_id);


--
-- Name: smart_boxes ukkggkkftwvv281733941u5svvl; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.smart_boxes
    ADD CONSTRAINT ukkggkkftwvv281733941u5svvl UNIQUE (device_serial);


--
-- Name: compartments ukml8yu3lha57fqblodj5dccom4; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.compartments
    ADD CONSTRAINT ukml8yu3lha57fqblodj5dccom4 UNIQUE (smart_box_id, compartment_number);


--
-- Name: box_compartments uknwjor9gwi7q19ij4t1cuhq6yr; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.box_compartments
    ADD CONSTRAINT uknwjor9gwi7q19ij4t1cuhq6yr UNIQUE (box_id, compartment_number);


--
-- Name: user_devices user_devices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_devices
    ADD CONSTRAINT user_devices_pkey PRIMARY KEY (id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: idx_box_logs_compartment_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_box_logs_compartment_id ON public.box_logs USING btree (compartment_id);


--
-- Name: idx_box_logs_event_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_box_logs_event_time ON public.box_logs USING btree (event_time);


--
-- Name: idx_caregiver_relations_caregiver_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_caregiver_relations_caregiver_id ON public.caregiver_relations USING btree (caregiver_user_id);


--
-- Name: idx_caregiver_relations_patient_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_caregiver_relations_patient_id ON public.caregiver_relations USING btree (patient_user_id);


--
-- Name: idx_dose_records_patient_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_dose_records_patient_id ON public.dose_records USING btree (patient_id);


--
-- Name: idx_dose_records_scheduled_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_dose_records_scheduled_at ON public.dose_records USING btree (scheduled_at);


--
-- Name: idx_dose_records_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_dose_records_status ON public.dose_records USING btree (status);


--
-- Name: idx_medications_prescription_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_medications_prescription_id ON public.medications USING btree (prescription_id);


--
-- Name: idx_notifications_is_read; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_is_read ON public.notifications USING btree (is_read);


--
-- Name: idx_notifications_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_user_id ON public.notifications USING btree (user_id);


--
-- Name: idx_prescriptions_doctor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_prescriptions_doctor_id ON public.prescriptions USING btree (doctor_id);


--
-- Name: idx_prescriptions_patient_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_prescriptions_patient_id ON public.prescriptions USING btree (patient_id);


--
-- Name: idx_prescriptions_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_prescriptions_status ON public.prescriptions USING btree (status);


--
-- Name: idx_schedule_days_schedule_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_schedule_days_schedule_id ON public.schedule_days USING btree (schedule_id);


--
-- Name: idx_schedules_medication_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_schedules_medication_id ON public.medication_schedules USING btree (medication_id);


--
-- Name: idx_user_devices_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_devices_user_id ON public.user_devices USING btree (user_id);


--
-- Name: idx_users_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_users_email ON public.users USING btree (email);


--
-- Name: idx_users_role; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_users_role ON public.users USING btree (role);


--
-- Name: ux_smart_boxes_device_serial_number; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_smart_boxes_device_serial_number ON public.smart_boxes USING btree (device_serial_number);


--
-- Name: adherence_reports adherence_reports_patient_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.adherence_reports
    ADD CONSTRAINT adherence_reports_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: adherence_reports adherence_reports_prescription_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.adherence_reports
    ADD CONSTRAINT adherence_reports_prescription_id_fkey FOREIGN KEY (prescription_id) REFERENCES public.prescriptions(id) ON DELETE SET NULL;


--
-- Name: box_compartments box_compartments_box_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.box_compartments
    ADD CONSTRAINT box_compartments_box_id_fkey FOREIGN KEY (box_id) REFERENCES public.smart_boxes(id) ON DELETE CASCADE;


--
-- Name: box_compartments box_compartments_medication_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.box_compartments
    ADD CONSTRAINT box_compartments_medication_id_fkey FOREIGN KEY (medication_id) REFERENCES public.medications(id) ON DELETE SET NULL;


--
-- Name: box_logs box_logs_compartment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.box_logs
    ADD CONSTRAINT box_logs_compartment_id_fkey FOREIGN KEY (compartment_id) REFERENCES public.box_compartments(id) ON DELETE CASCADE;


--
-- Name: caregiver_relations caregiver_relations_caregiver_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.caregiver_relations
    ADD CONSTRAINT caregiver_relations_caregiver_user_id_fkey FOREIGN KEY (caregiver_user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: caregiver_relations caregiver_relations_patient_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.caregiver_relations
    ADD CONSTRAINT caregiver_relations_patient_user_id_fkey FOREIGN KEY (patient_user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: doctor_profiles doctor_profiles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doctor_profiles
    ADD CONSTRAINT doctor_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: dose_records dose_records_compartment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dose_records
    ADD CONSTRAINT dose_records_compartment_id_fkey FOREIGN KEY (compartment_id) REFERENCES public.box_compartments(id) ON DELETE SET NULL;


--
-- Name: dose_records dose_records_medication_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dose_records
    ADD CONSTRAINT dose_records_medication_id_fkey FOREIGN KEY (medication_id) REFERENCES public.medications(id);


--
-- Name: dose_records dose_records_patient_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dose_records
    ADD CONSTRAINT dose_records_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.users(id);


--
-- Name: dose_records dose_records_schedule_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dose_records
    ADD CONSTRAINT dose_records_schedule_id_fkey FOREIGN KEY (schedule_id) REFERENCES public.medication_schedules(id) ON DELETE SET NULL;


--
-- Name: doses fk1kgvsxykithx49jdpeus5me1w; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doses
    ADD CONSTRAINT fk1kgvsxykithx49jdpeus5me1w FOREIGN KEY (medication_id) REFERENCES public.medications(id);


--
-- Name: compartment_doses fk7oqyq99dnkoprhnns1e7lit8c; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.compartment_doses
    ADD CONSTRAINT fk7oqyq99dnkoprhnns1e7lit8c FOREIGN KEY (compartment_id) REFERENCES public.compartments(id);


--
-- Name: compartments fkddt8xrnh6pqjb8c67sofi6njj; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.compartments
    ADD CONSTRAINT fkddt8xrnh6pqjb8c67sofi6njj FOREIGN KEY (medication_id) REFERENCES public.medications(id);


--
-- Name: compartment_doses fkl90fhic4vpnuccd00iq2h7ac4; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.compartment_doses
    ADD CONSTRAINT fkl90fhic4vpnuccd00iq2h7ac4 FOREIGN KEY (dose_id) REFERENCES public.doses(id);


--
-- Name: doses fkp8dcbcvr7gmxlf6kojmuf70hi; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doses
    ADD CONSTRAINT fkp8dcbcvr7gmxlf6kojmuf70hi FOREIGN KEY (recorded_by) REFERENCES public.users(id);


--
-- Name: compartments fkqg06mmysqk1plt3lyr1anynfa; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.compartments
    ADD CONSTRAINT fkqg06mmysqk1plt3lyr1anynfa FOREIGN KEY (smart_box_id) REFERENCES public.smart_boxes(id);


--
-- Name: medication_schedules medication_schedules_medication_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medication_schedules
    ADD CONSTRAINT medication_schedules_medication_id_fkey FOREIGN KEY (medication_id) REFERENCES public.medications(id) ON DELETE CASCADE;


--
-- Name: medications medications_prescription_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medications
    ADD CONSTRAINT medications_prescription_id_fkey FOREIGN KEY (prescription_id) REFERENCES public.prescriptions(id) ON DELETE CASCADE;


--
-- Name: notifications notifications_dose_record_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_dose_record_id_fkey FOREIGN KEY (dose_record_id) REFERENCES public.dose_records(id) ON DELETE SET NULL;


--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: patient_profiles patient_profiles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.patient_profiles
    ADD CONSTRAINT patient_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: prescriptions prescriptions_doctor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prescriptions
    ADD CONSTRAINT prescriptions_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES public.users(id);


--
-- Name: prescriptions prescriptions_patient_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prescriptions
    ADD CONSTRAINT prescriptions_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.users(id);


--
-- Name: schedule_days schedule_days_schedule_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedule_days
    ADD CONSTRAINT schedule_days_schedule_id_fkey FOREIGN KEY (schedule_id) REFERENCES public.medication_schedules(id) ON DELETE CASCADE;


--
-- Name: smart_boxes smart_boxes_patient_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.smart_boxes
    ADD CONSTRAINT smart_boxes_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_devices user_devices_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_devices
    ADD CONSTRAINT user_devices_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict HNz1rtT8wfv3WVhulbwB0r0igtzy49CR7b3lBpt0jvTZR9TG48Qushb3KmFczSW
