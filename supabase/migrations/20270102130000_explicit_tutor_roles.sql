-- Explicit ADMIN role for the two accounts that relied on the removed
-- admin e-mail tutor exceptions (Daniel Verton and Ruudy Mbouza-Bayonne).
--
-- Decision of 2 January 2027: the ADMIN role already grants tutor capability,
-- so both accounts must carry the persisted ADMIN role explicitly. The role
-- column stores a single value and no separate tutor role row is needed.
-- If one of the accounts has another role, it is set to ADMIN and its sessions
-- are revoked so old JWT cookies cannot keep the previous role. If an account
-- is already ADMIN, it is left unchanged and its sessions stay valid.
BEGIN;

DO $$
DECLARE
  target record;
BEGIN
  FOR target IN
    SELECT id, role
    FROM public.profiles
    WHERE lower(email) IN (
        'daniel.verton@sikaschool.com',
        'ruudy.mbouza-bayonne@sikaschool.com'
      )
      AND role IS DISTINCT FROM 'ADMIN'
  LOOP
    UPDATE public.profiles
    SET role = 'ADMIN', updated_at = now()
    WHERE id = target.id;

    PERFORM public.revoke_user_sessions(target.id);
  END LOOP;

  IF (
    SELECT count(*)
    FROM public.profiles
    WHERE lower(email) IN (
        'daniel.verton@sikaschool.com',
        'ruudy.mbouza-bayonne@sikaschool.com'
      )
      AND role = 'ADMIN'
  ) <> 2 THEN
    RAISE EXCEPTION 'Expected two explicit ADMIN accounts' USING ERRCODE = 'P0001';
  END IF;
END $$;

COMMIT;
