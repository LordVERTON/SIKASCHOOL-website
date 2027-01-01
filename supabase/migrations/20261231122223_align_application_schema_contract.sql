BEGIN;
SET LOCAL lock_timeout = '10s';

-- Canonical application contract: retain the hosted column names and the
-- nullable rating read by the dashboard. No production rows are imported.
ALTER TABLE public.sessions
  ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS tutor_rating integer;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.sessions'::regclass AND conname='sessions_tutor_rating_check') THEN
    ALTER TABLE public.sessions ADD CONSTRAINT sessions_tutor_rating_check CHECK (tutor_rating >= 1 AND tutor_rating <= 5);
  END IF;
  IF EXISTS(SELECT 1 FROM public.sessions WHERE length(subject)>100 OR subject IS NULL OR status IS NULL) THEN
    RAISE EXCEPTION 'Session subject/status requires explicit reconciliation';
  END IF;
  IF EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.sessions'::regclass AND attname='topics_covered' AND atttypid='text[]'::regtype) THEN
    ALTER TABLE public.sessions ALTER COLUMN topics_covered TYPE text USING array_to_string(topics_covered, ', ');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.sessions'::regclass AND conname='sessions_type_check') THEN
    ALTER TABLE public.sessions ADD CONSTRAINT sessions_type_check CHECK (session_type IN ('NOTA','AVA','TODA'));
  END IF;
END $$;
ALTER TABLE public.sessions
  ALTER COLUMN subject TYPE varchar(100),
  ALTER COLUMN subject SET NOT NULL,
  ALTER COLUMN status DROP DEFAULT,
  ALTER COLUMN status SET NOT NULL,
  ALTER COLUMN started_at DROP NOT NULL,
  ALTER COLUMN duration_minutes SET DEFAULT 60,
  DROP COLUMN IF EXISTS payment_status,
  DROP COLUMN IF EXISTS payment_amount_cents;
ALTER TABLE public.tutor_student_assignments
  ALTER COLUMN tutor_id SET NOT NULL,
  ALTER COLUMN student_id SET NOT NULL;

-- Preserve amounts, statuses and dates when upgrading the former local table.
-- Mixed aliases need a deliberate reconciliation rather than silently choosing
-- one financial value. Production already uses the canonical names.
DO $$
DECLARE names text[]; old_name text; new_name text;
BEGIN
  FOREACH names SLICE 1 IN ARRAY ARRAY[
    ['payment_status','status'],
    ['processed_at','paid_at'],
    ['platform_fee_cents','platform_commission_cents']
  ] LOOP
    old_name:=names[1]; new_name:=names[2];
    IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='session_payments' AND column_name=old_name) THEN
      IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='session_payments' AND column_name=new_name) THEN
        RAISE EXCEPTION 'Mixed session payment aliases: % and %',old_name,new_name;
      END IF;
      EXECUTE format('ALTER TABLE public.session_payments RENAME COLUMN %I TO %I',old_name,new_name);
    END IF;
  END LOOP;
END $$;
-- Pending/failed demo allocations are not earned commissions. A settled row
-- with missing amounts is intentionally rejected by the NOT NULL constraints.
UPDATE public.session_payments SET tutor_commission_cents=0
  WHERE status IN ('PENDING','FAILED') AND tutor_commission_cents IS NULL;
UPDATE public.session_payments SET platform_commission_cents=0
  WHERE status IN ('PENDING','FAILED') AND platform_commission_cents IS NULL;
ALTER TABLE public.session_payments
  ALTER COLUMN status DROP DEFAULT,
  ALTER COLUMN status SET NOT NULL,
  ALTER COLUMN tutor_commission_cents SET NOT NULL,
  ALTER COLUMN platform_commission_cents SET NOT NULL,
  DROP COLUMN IF EXISTS currency,
  DROP COLUMN IF EXISTS payment_type,
  DROP COLUMN IF EXISTS payment_method,
  DROP COLUMN IF EXISTS payment_reference;
ALTER TABLE public.session_payments DROP CONSTRAINT IF EXISTS session_payments_status_check;
ALTER TABLE public.session_payments ADD CONSTRAINT session_payments_status_check
  CHECK (status IN ('PENDING','PAID','FAILED','REFUNDED'));

-- These hosted policies were not captured in the old consolidated baseline.
-- Table grants remain unchanged: browser clients still cannot write these rows.
DO $$ BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='session_payments' AND policyname='Users can view their own payments') THEN
    CREATE POLICY "Users can view their own payments" ON public.session_payments FOR SELECT USING (student_id=auth.uid() OR tutor_id=auth.uid());
  END IF;
  IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='sessions' AND policyname='Users can view their own sessions') THEN
    CREATE POLICY "Users can view their own sessions" ON public.sessions FOR SELECT USING (student_id=auth.uid() OR tutor_id=auth.uid());
  END IF;
  IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='sessions' AND policyname='Tutors can update their sessions') THEN
    CREATE POLICY "Tutors can update their sessions" ON public.sessions FOR UPDATE USING (tutor_id=auth.uid());
  END IF;
END $$;
COMMIT;
