BEGIN;

ALTER TABLE public.payments
  ADD COLUMN refunded_amount_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN refunded_sessions integer NOT NULL DEFAULT 0,
  ADD CONSTRAINT payments_refunded_amount_valid CHECK
    (refunded_amount_cents >= 0 AND refunded_amount_cents <= amount_cents),
  ADD CONSTRAINT payments_refunded_sessions_valid CHECK
    (refunded_sessions >= 0 AND refunded_sessions <= sessions_count);
ALTER TABLE public.student_credits
  ADD COLUMN total_refunded integer NOT NULL DEFAULT 0 CHECK (total_refunded >= 0);
ALTER TABLE public.subscriptions ADD COLUMN cancel_at timestamptz;
CREATE UNIQUE INDEX payments_stripe_intent_unique ON public.payments(stripe_payment_intent);

-- Failed invoices have a financial history row, but never grant credits.
-- The same source lock as apply_stripe_payment serializes failure/success races.
CREATE FUNCTION public.record_stripe_failed_invoice(p_event_id text, p_payment jsonb)
RETURNS TABLE(payment_id uuid, applied boolean)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE v_new public.payments%ROWTYPE; v_old public.payments%ROWTYPE;
BEGIN
  v_new := jsonb_populate_record(NULL::public.payments, p_payment);
  IF p_event_id IS NULL OR p_event_id NOT LIKE 'evt_%'
    OR v_new.student_id IS NULL OR v_new.plan_id IS NULL
    OR v_new.kind IS DISTINCT FROM 'SUBSCRIPTION'
    OR v_new.stripe_invoice_id IS NULL OR v_new.stripe_checkout_session IS NOT NULL
    OR v_new.stripe_subscription_id IS NULL
    OR v_new.level IS NULL OR v_new.level NOT IN ('COLLEGE','LYCEE','SUPERIEUR')
    OR v_new.sessions_count IS NULL OR v_new.sessions_count <= 0
    OR v_new.amount_cents IS NULL OR v_new.amount_cents < 0
    OR v_new.currency IS NULL OR v_new.currency !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'Invalid failed invoice contract' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('invoice:' || v_new.stripe_invoice_id, 0));
  SELECT * INTO v_old FROM public.payments WHERE stripe_invoice_id = v_new.stripe_invoice_id FOR UPDATE;
  IF FOUND THEN
    IF v_old.student_id <> v_new.student_id THEN
      RAISE EXCEPTION 'Invoice owner mismatch' USING ERRCODE = '22023';
    END IF;
    IF v_old.status NOT IN ('PENDING','FAILED') THEN
      RETURN QUERY SELECT v_old.id, false; RETURN;
    END IF;
    UPDATE public.payments SET status = 'FAILED', amount_cents = v_new.amount_cents,
      hosted_invoice_url = v_new.hosted_invoice_url, invoice_pdf_url = v_new.invoice_pdf_url,
      stripe_subscription_id = v_new.stripe_subscription_id,
      stripe_customer_id = v_new.stripe_customer_id
    WHERE id = v_old.id;
    RETURN QUERY SELECT v_old.id, true; RETURN;
  END IF;
  INSERT INTO public.payments(student_id, stripe_invoice_id, stripe_subscription_id,
    stripe_customer_id, stripe_payment_intent, plan_id, kind, level, sessions_count,
    amount_cents, currency, status, paid_at, hosted_invoice_url, invoice_pdf_url)
  VALUES(v_new.student_id, v_new.stripe_invoice_id, v_new.stripe_subscription_id,
    v_new.stripe_customer_id, v_new.stripe_payment_intent, v_new.plan_id, 'SUBSCRIPTION',
    v_new.level, v_new.sessions_count, v_new.amount_cents, v_new.currency, 'FAILED', NULL,
    v_new.hosted_invoice_url, v_new.invoice_pdf_url) RETURNING id INTO v_old.id;
  RETURN QUERY SELECT v_old.id, true;
END;
$$;
REVOKE ALL ON FUNCTION public.record_stripe_failed_invoice(text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_stripe_failed_invoice(text,jsonb) TO service_role;

-- Cumulative refunded amount is monotonic. Rounding is on the cumulative total,
-- never on individual refunds. Negative balances represent the approved debt
-- policy; future purchases naturally offset the debt on the same level.
CREATE FUNCTION public.apply_stripe_refund(p_event_id text, p_payment_id uuid, p_refund jsonb)
RETURNS TABLE(payment_id uuid, applied boolean, revoked_sessions integer)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_payment public.payments%ROWTYPE; v_source text; v_amount integer;
  v_total integer; v_target integer; v_delta integer; v_intent text; v_charge text;
BEGIN
  v_intent := p_refund->>'stripe_payment_intent';
  v_charge := p_refund->>'stripe_charge_id';
  v_amount := (p_refund->>'amount_cents')::integer;
  v_total := (p_refund->>'refunded_amount_cents')::integer;
  IF p_event_id IS NULL OR p_event_id NOT LIKE 'evt_%' OR p_payment_id IS NULL
    OR v_intent IS NULL OR v_intent NOT LIKE 'pi_%'
    OR v_charge IS NULL OR v_charge NOT LIKE 'ch_%'
    OR v_amount IS NULL OR v_amount <= 0 OR v_total IS NULL
    OR v_total < 0 OR v_total > v_amount THEN
    RAISE EXCEPTION 'Invalid Stripe refund contract' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_payment FROM public.payments WHERE id = p_payment_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment not recorded yet' USING ERRCODE = 'P0001'; END IF;
  v_source := CASE WHEN v_payment.kind = 'SUBSCRIPTION'
    THEN 'invoice:' || v_payment.stripe_invoice_id ELSE 'checkout:' || v_payment.stripe_checkout_session END;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_source, 0));
  SELECT * INTO v_payment FROM public.payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment not recorded yet' USING ERRCODE = 'P0001'; END IF;
  IF (v_payment.stripe_payment_intent IS NOT NULL AND v_payment.stripe_payment_intent <> v_intent)
    OR v_payment.stripe_invoice_id IS DISTINCT FROM (p_refund->>'stripe_invoice_id')
    OR v_payment.amount_cents <> v_amount
    OR v_payment.currency IS DISTINCT FROM (p_refund->>'currency') THEN
    RAISE EXCEPTION 'Refund payment reference mismatch' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.student_credit_ledger l
    WHERE l.payment_id = v_payment.id AND l.stripe_source_ref = v_source
      AND l.student_id = v_payment.student_id AND l.level = v_payment.level
      AND l.delta = v_payment.sessions_count) THEN
    RAISE EXCEPTION 'Refund requires a reconciled purchase ledger' USING ERRCODE = 'P0001';
  END IF;
  v_total := GREATEST(v_payment.refunded_amount_cents, v_total);
  v_target := floor(v_payment.sessions_count::numeric * v_total / v_payment.amount_cents)::integer;
  v_delta := v_target - v_payment.refunded_sessions;
  UPDATE public.payments SET stripe_payment_intent = v_intent,
    refunded_amount_cents = v_total, refunded_sessions = v_target,
    status = CASE WHEN v_total = amount_cents THEN 'REFUNDED'
      WHEN v_total > 0 THEN 'PARTIALLY_REFUNDED' ELSE status END
  WHERE id = v_payment.id;
  IF v_delta > 0 THEN
    INSERT INTO public.student_credit_ledger(student_id,level,delta,reason,payment_id,stripe_event_id,stripe_source_ref)
    VALUES(v_payment.student_id,v_payment.level,-v_delta,'STRIPE_REFUND',v_payment.id,
      p_event_id,'refund:' || v_charge || ':' || v_target);
    UPDATE public.student_credits SET remaining_sessions = remaining_sessions - v_delta,
      total_refunded = total_refunded + v_delta
    WHERE student_id = v_payment.student_id AND level = v_payment.level;
    IF NOT FOUND THEN RAISE EXCEPTION 'Credit balance missing' USING ERRCODE = 'P0001'; END IF;
  END IF;
  RETURN QUERY SELECT v_payment.id, v_delta > 0, v_delta;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_stripe_refund(text,uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_stripe_refund(text,uuid,jsonb) TO service_role;

-- apply_stripe_payment is replaced below to repair missing modern references on
-- harmless replays, without altering paid/refunded status or granting twice.

CREATE OR REPLACE FUNCTION public.apply_stripe_payment(p_event_id text, p_payment jsonb)
RETURNS TABLE (payment_id uuid, applied boolean)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_payment public.payments%ROWTYPE;
  v_existing public.payments%ROWTYPE;
  v_source text;
  v_ledger public.student_credit_ledger%ROWTYPE;
  v_reason text;
BEGIN
  v_payment := jsonb_populate_record(NULL::public.payments, p_payment);
  IF p_event_id IS NULL OR p_event_id NOT LIKE 'evt_%'
     OR v_payment.student_id IS NULL OR v_payment.plan_id IS NULL
     OR v_payment.kind IS NULL OR v_payment.kind NOT IN ('PACK', 'SESSION', 'SUBSCRIPTION')
     OR v_payment.level IS NULL OR v_payment.level NOT IN ('COLLEGE', 'LYCEE', 'SUPERIEUR')
     OR v_payment.sessions_count IS NULL OR v_payment.sessions_count <= 0
     OR v_payment.amount_cents IS NULL OR v_payment.amount_cents < 0
     OR v_payment.currency IS NULL OR v_payment.currency !~ '^[A-Z]{3}$'
     OR v_payment.paid_at IS NULL THEN
    RAISE EXCEPTION 'Invalid Stripe payment contract' USING ERRCODE = '22023';
  END IF;
  IF v_payment.kind = 'SUBSCRIPTION' THEN
    IF v_payment.stripe_invoice_id IS NULL OR v_payment.stripe_checkout_session IS NOT NULL THEN
      RAISE EXCEPTION 'Missing subscription invoice' USING ERRCODE = '22023';
    END IF;
    v_source := 'invoice:' || v_payment.stripe_invoice_id;
    v_reason := 'SUBSCRIPTION_RENEWAL';
  ELSE
    IF v_payment.stripe_checkout_session IS NULL THEN
      RAISE EXCEPTION 'Missing checkout session' USING ERRCODE = '22023';
    END IF;
    v_source := 'checkout:' || v_payment.stripe_checkout_session;
    v_reason := CASE v_payment.kind WHEN 'PACK' THEN 'PACK_PURCHASE' ELSE 'SESSION_PURCHASE' END;
  END IF;

  -- Serializes both different events for one invoice and retries of one event.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_source, 0));
  SELECT * INTO v_ledger FROM public.student_credit_ledger l
    WHERE l.stripe_source_ref = v_source OR l.stripe_event_id = p_event_id;
  IF FOUND THEN
    IF v_ledger.stripe_source_ref <> v_source OR v_ledger.student_id <> v_payment.student_id
       OR v_ledger.level <> v_payment.level OR v_ledger.delta <> v_payment.sessions_count THEN
      RAISE EXCEPTION 'Stripe payment reference mismatch' USING ERRCODE = '22023';
    END IF;
    IF v_payment.stripe_payment_intent IS NOT NULL THEN
      UPDATE public.payments SET stripe_payment_intent = v_payment.stripe_payment_intent
      WHERE id = v_ledger.payment_id
        AND (stripe_payment_intent IS NULL OR stripe_payment_intent = v_payment.stripe_payment_intent);
      IF NOT FOUND THEN RAISE EXCEPTION 'Stripe intent reference mismatch' USING ERRCODE = '22023'; END IF;
    END IF;
    RETURN QUERY SELECT v_ledger.payment_id, false;
    RETURN;
  END IF;

  SELECT * INTO v_existing FROM public.payments p
    WHERE (v_payment.stripe_checkout_session IS NOT NULL AND p.stripe_checkout_session = v_payment.stripe_checkout_session)
       OR (v_payment.stripe_invoice_id IS NOT NULL AND p.stripe_invoice_id = v_payment.stripe_invoice_id)
    FOR UPDATE;
  IF FOUND THEN
    -- Old ledger entries have no reliable Stripe reference. Never guess and recredit.
    IF v_existing.status IN ('PAID', 'PARTIALLY_REFUNDED', 'REFUNDED') THEN
      RAISE EXCEPTION 'Legacy payment requires reconciliation' USING ERRCODE = 'P0001';
    END IF;
    IF v_existing.student_id <> v_payment.student_id THEN
      RAISE EXCEPTION 'Stripe payment owner mismatch' USING ERRCODE = '22023';
    END IF;
    UPDATE public.payments SET status = 'PAID', paid_at = v_payment.paid_at,
      amount_cents = v_payment.amount_cents, currency = v_payment.currency,
      sessions_count = v_payment.sessions_count, plan_id = v_payment.plan_id,
      kind = v_payment.kind, level = v_payment.level,
      stripe_customer_id = v_payment.stripe_customer_id, stripe_subscription_id = v_payment.stripe_subscription_id,
      stripe_payment_intent = v_payment.stripe_payment_intent,
      hosted_invoice_url = v_payment.hosted_invoice_url, invoice_pdf_url = v_payment.invoice_pdf_url
    WHERE id = v_existing.id RETURNING * INTO v_payment;
  ELSE
    INSERT INTO public.payments (student_id, stripe_customer_id, stripe_checkout_session,
      stripe_payment_intent, stripe_invoice_id, stripe_subscription_id, plan_id, kind,
      level, sessions_count, amount_cents, currency, status, paid_at, hosted_invoice_url, invoice_pdf_url)
    VALUES (v_payment.student_id, v_payment.stripe_customer_id, v_payment.stripe_checkout_session,
      v_payment.stripe_payment_intent, v_payment.stripe_invoice_id, v_payment.stripe_subscription_id,
      v_payment.plan_id, v_payment.kind, v_payment.level, v_payment.sessions_count,
      v_payment.amount_cents, v_payment.currency, 'PAID', v_payment.paid_at,
      v_payment.hosted_invoice_url, v_payment.invoice_pdf_url)
    RETURNING * INTO v_payment;
  END IF;

  INSERT INTO public.student_credit_ledger
    (student_id, level, delta, reason, payment_id, stripe_event_id, stripe_source_ref)
  VALUES (v_payment.student_id, v_payment.level, v_payment.sessions_count, v_reason,
    v_payment.id, p_event_id, v_source);
  INSERT INTO public.student_credits (student_id, level, remaining_sessions, total_purchased, total_consumed)
  VALUES (v_payment.student_id, v_payment.level, v_payment.sessions_count, v_payment.sessions_count, 0)
  ON CONFLICT (student_id, level) DO UPDATE SET
    remaining_sessions = public.student_credits.remaining_sessions + EXCLUDED.remaining_sessions,
    total_purchased = public.student_credits.total_purchased + EXCLUDED.total_purchased;
  RETURN QUERY SELECT v_payment.id, true;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_stripe_payment(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_stripe_payment(text, jsonb) TO service_role;

COMMIT;
