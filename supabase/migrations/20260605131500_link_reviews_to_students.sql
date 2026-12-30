-- May be applied before Auth migration (users) or caught up afterwards (profiles).
-- Resolve the real table rather than recreating the obsolete public.users name.
DO $$
DECLARE identity_table regclass := coalesce(to_regclass('public.profiles'), to_regclass('public.users'));
BEGIN
  IF identity_table IS NULL THEN RAISE EXCEPTION 'Identity table required for review links'; END IF;
  EXECUTE format('ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS student_id uuid REFERENCES %s(id) ON DELETE SET NULL', identity_table);
  EXECUTE format('ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS tutor_id uuid REFERENCES %s(id) ON DELETE SET NULL', identity_table);
  EXECUTE format($sql$
    UPDATE public.reviews AS review SET student_id = account.id
    FROM %s AS account
    WHERE review.student_id IS NULL
      AND lower(trim(review.student_name)) = lower(trim(concat_ws(' ', account.first_name, account.last_name)))
      AND account.role = 'STUDENT'
  $sql$, identity_table);
END;
$$;

CREATE INDEX IF NOT EXISTS idx_reviews_student_id ON public.reviews(student_id);
CREATE INDEX IF NOT EXISTS idx_reviews_tutor_id ON public.reviews(tutor_id);
