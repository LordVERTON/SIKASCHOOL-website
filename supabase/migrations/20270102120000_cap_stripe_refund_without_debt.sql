BEGIN;

-- Refunds are prorated on the cumulative refunded amount, but credit
-- revocation is capped at the available balance. A refund whose revocation
-- exceeds the remaining balance requires explicit manual approval; it never
-- creates negative credit debt.
DROP FUNCTION public.apply_stripe_refund(text, uuid, jsonb);

CREATE FUNCTION public.apply_stripe_refund(
  p_event_id text,
  p_payment_id uuid,
  p_refund jsonb,
  p_manual_approval boolean DEFAULT false
)
RETURNS TABLE(payment_id uuid, applied boolean, revoked_sessions integer)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_payment public.payments%ROWTYPE; v_source text; v_amount integer;
  v_total integer; v_target integer; v_delta integer; v_intent text; v_charge text;
  v_remaining integer; v_revoked integer;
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
  v_delta := GREATEST(v_target - v_payment.refunded_sessions, 0);
  SELECT GREATEST(c.remaining_sessions, 0) INTO v_remaining
  FROM public.student_credits c
  WHERE c.student_id = v_payment.student_id AND c.level = v_payment.level
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Credit balance missing' USING ERRCODE = 'P0001';
  END IF;
  IF v_delta > v_remaining AND p_manual_approval IS NOT TRUE THEN
    RAISE EXCEPTION 'Refund exceeds remaining credits; manual approval required'
      USING ERRCODE = 'P0001';
  END IF;
  v_revoked := LEAST(v_delta, v_remaining);
  UPDATE public.payments SET stripe_payment_intent = v_intent,
    refunded_amount_cents = v_total, refunded_sessions = v_target,
    status = CASE WHEN v_total = amount_cents THEN 'REFUNDED'
      WHEN v_total > 0 THEN 'PARTIALLY_REFUNDED' ELSE status END
  WHERE id = v_payment.id;
  IF v_revoked > 0 THEN
    INSERT INTO public.student_credit_ledger(student_id,level,delta,reason,payment_id,stripe_event_id,stripe_source_ref)
    VALUES(v_payment.student_id,v_payment.level,-v_revoked,'STRIPE_REFUND',v_payment.id,
      p_event_id,'refund:' || v_charge || ':' || v_target);
    UPDATE public.student_credits SET remaining_sessions = remaining_sessions - v_revoked,
      total_refunded = total_refunded + v_revoked
    WHERE student_id = v_payment.student_id AND level = v_payment.level;
    IF NOT FOUND THEN RAISE EXCEPTION 'Credit balance missing' USING ERRCODE = 'P0001'; END IF;
  END IF;
  RETURN QUERY SELECT v_payment.id, v_revoked > 0, v_revoked;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_stripe_refund(text,uuid,jsonb,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_stripe_refund(text,uuid,jsonb,boolean) TO service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
