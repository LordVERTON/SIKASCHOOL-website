BEGIN;

-- Application session generation. Auth.js puts the current value in the JWT
-- at sign-in; the API compares it with the profile on every request.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS session_version integer NOT NULL DEFAULT 0;
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_session_version_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_session_version_check CHECK (session_version >= 0);

-- Service-only global revocation: increment the application generation and
-- delete Supabase Auth sessions (refresh tokens cascade from sessions). Access
-- tokens stay valid until their short JWT expiry; this also closes the
-- browser Supabase session without needing the user's access token.
CREATE OR REPLACE FUNCTION public.revoke_user_sessions(p_user_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE next_version integer;
BEGIN
  UPDATE public.profiles
    SET session_version = session_version + 1, updated_at = now()
    WHERE id = p_user_id
    RETURNING session_version INTO next_version;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0002';
  END IF;
  DELETE FROM auth.sessions WHERE user_id = p_user_id;
  RETURN next_version;
END;
$$;
REVOKE ALL ON FUNCTION public.revoke_user_sessions(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_user_sessions(uuid) TO service_role;

COMMIT;
