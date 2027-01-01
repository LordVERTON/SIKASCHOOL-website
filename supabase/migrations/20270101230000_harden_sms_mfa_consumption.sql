-- TECH-015: atomically issue, verify and consume SMS 2FA challenges.
--
-- A single locked read/update makes replay and concurrent verification fail.
-- Failed attempts and sends are counted inside the same row lock, so parallel
-- requests cannot multiply the allowed attempts or sends. The six-digit code
-- is never stored: callers send an HMAC-SHA256 digest computed with a server
-- secret.
BEGIN;

CREATE OR REPLACE FUNCTION public.issue_sms_mfa_challenge(
  p_user_id uuid,
  p_credential_type text,
  p_payload jsonb,
  p_expires_at timestamptz,
  p_window_ms integer,
  p_max_sends integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  challenge public.user_security_challenges%ROWTYPE;
  payload jsonb;
  now_ms bigint;
  window_started bigint;
  sends integer;
  max_sends integer;
BEGIN
  max_sends := greatest(COALESCE(p_max_sends, 1), 1);
  now_ms := floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint;

  LOOP
    SELECT * INTO challenge
    FROM public.user_security_challenges
    WHERE user_id = p_user_id
      AND credential_type = p_credential_type
    FOR UPDATE;

    IF NOT FOUND THEN
      BEGIN
        INSERT INTO public.user_security_challenges (
          user_id, credential_type, credential_value, is_active,
          last_used_at, expires_at, updated_at
        )
        VALUES (
          p_user_id,
          p_credential_type,
          (COALESCE(p_payload, '{}'::jsonb) || jsonb_build_object(
            'attempts', 0,
            'sends', 1,
            'windowStartedAt', now_ms
          ))::text,
          true,
          NULL,
          p_expires_at,
          now()
        );
        RETURN true;
      EXCEPTION WHEN unique_violation THEN
        -- A concurrent request inserted the challenge first; retry with a lock.
        NULL;
      END;
    ELSE
      payload := COALESCE(NULLIF(challenge.credential_value, '')::jsonb, '{}'::jsonb);
      window_started := COALESCE((payload->>'windowStartedAt')::bigint, now_ms);
      IF now_ms - window_started >= greatest(COALESCE(p_window_ms, 0), 1) THEN
        window_started := now_ms;
        sends := 1;
      ELSE
        sends := COALESCE((payload->>'sends')::integer, 0) + 1;
      END IF;

      IF sends > max_sends THEN
        RETURN false;
      END IF;

      UPDATE public.user_security_challenges
      SET credential_value = (
            COALESCE(p_payload, '{}'::jsonb) || jsonb_build_object(
              'attempts', 0,
              'sends', sends,
              'windowStartedAt', window_started
            )
          )::text,
          is_active = true,
          last_used_at = NULL,
          expires_at = p_expires_at,
          updated_at = now()
      WHERE id = challenge.id;
      RETURN true;
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_and_consume_sms_mfa(
  p_user_id uuid,
  p_credential_type text,
  p_ticket text,
  p_phone text,
  p_code_hash text,
  p_max_attempts integer
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  challenge public.user_security_challenges%ROWTYPE;
  payload jsonb;
  attempts integer;
  max_attempts integer;
BEGIN
  max_attempts := greatest(COALESCE(p_max_attempts, 1), 1);

  SELECT * INTO challenge
  FROM public.user_security_challenges
  WHERE user_id = p_user_id
    AND credential_type = p_credential_type
  FOR UPDATE;

  IF NOT FOUND OR challenge.is_active IS NOT TRUE THEN
    RETURN 'inactive';
  END IF;

  IF challenge.expires_at IS NOT NULL AND challenge.expires_at <= now() THEN
    UPDATE public.user_security_challenges
    SET is_active = false, updated_at = now()
    WHERE id = challenge.id;
    RETURN 'expired';
  END IF;

  payload := COALESCE(NULLIF(challenge.credential_value, '')::jsonb, '{}'::jsonb);

  IF p_ticket IS NOT NULL AND payload->>'ticket' IS DISTINCT FROM p_ticket THEN
    RETURN 'invalid';
  END IF;

  IF p_phone IS NOT NULL AND payload->>'phone' IS DISTINCT FROM p_phone THEN
    RETURN 'invalid';
  END IF;

  attempts := COALESCE((payload->>'attempts')::integer, 0);
  IF attempts >= max_attempts THEN
    UPDATE public.user_security_challenges
    SET is_active = false, updated_at = now()
    WHERE id = challenge.id;
    RETURN 'locked';
  END IF;

  attempts := attempts + 1;
  payload := jsonb_set(payload, '{attempts}', to_jsonb(attempts), true);

  IF payload->>'codeHash' IS NOT NULL
    AND payload->>'codeHash' = p_code_hash THEN
    UPDATE public.user_security_challenges
    SET credential_value = payload::text,
        is_active = false,
        last_used_at = now(),
        updated_at = now()
    WHERE id = challenge.id;
    RETURN 'ok';
  END IF;

  UPDATE public.user_security_challenges
  SET credential_value = payload::text,
      is_active = (attempts < max_attempts),
      updated_at = now()
  WHERE id = challenge.id;
  RETURN 'invalid';
END;
$$;

REVOKE ALL ON FUNCTION public.issue_sms_mfa_challenge(uuid, text, jsonb, timestamptz, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_sms_mfa_challenge(uuid, text, jsonb, timestamptz, integer, integer) TO service_role;

REVOKE ALL ON FUNCTION public.verify_and_consume_sms_mfa(uuid, text, text, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_and_consume_sms_mfa(uuid, text, text, text, text, integer) TO service_role;

-- Sessions issued before MFA enforcement carry no mfaAt claim. Revoke every
-- existing session of accounts that already have SMS 2FA enabled so they must
-- sign in again through the enforced challenge.
DO $$
DECLARE
  account record;
BEGIN
  FOR account IN
    SELECT DISTINCT user_id
    FROM public.user_security_challenges
    WHERE credential_type = 'sms_2fa_enabled'
      AND is_active IS TRUE
      AND credential_value = 'true'
      AND user_id IS NOT NULL
  LOOP
    PERFORM public.revoke_user_sessions(account.user_id);
  END LOOP;
END;
$$;

COMMIT;
