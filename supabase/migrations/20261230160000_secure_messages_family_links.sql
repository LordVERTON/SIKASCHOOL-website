BEGIN;

-- Service-only operation. No public e-mail-based linking or silent replacement.
CREATE TABLE public.family_link_approvals (
  parent_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  approved_by uuid NOT NULL REFERENCES public.profiles(id),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 10 AND 500),
  approved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (parent_id, student_id)
);
ALTER TABLE public.family_link_approvals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.family_link_approvals FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.family_link_approvals FROM service_role;
GRANT SELECT, INSERT ON public.family_link_approvals TO service_role;

CREATE FUNCTION public.approve_family_link(p_actor_id uuid, p_parent_id uuid, p_student_id uuid, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE existing_parent uuid;
BEGIN
  -- Deterministic profile locks serialize concurrent decisions, including two
  -- different students for the same parent and role/deactivation changes.
  PERFORM id FROM public.profiles WHERE id IN (p_actor_id, p_parent_id, p_student_id) ORDER BY id FOR UPDATE;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_actor_id AND role = 'ADMIN' AND is_active) THEN
    RAISE EXCEPTION 'Administrator required' USING ERRCODE = '42501';
  END IF;
  IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 10 AND 500
    OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_parent_id AND role = 'PARENT' AND is_active)
    OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_student_id AND role = 'STUDENT' AND is_active) THEN
    RAISE EXCEPTION 'Invalid family approval' USING ERRCODE = '22023';
  END IF;
  SELECT parents_linked INTO existing_parent FROM public.students WHERE user_id = p_student_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student record required' USING ERRCODE = '22023'; END IF;
  IF existing_parent IS NOT NULL AND existing_parent <> p_parent_id THEN
    RAISE EXCEPTION 'Existing family link preserved' USING ERRCODE = '23505';
  END IF;
  UPDATE public.students SET parents_linked = p_parent_id WHERE user_id = p_student_id;
  INSERT INTO public.family_link_approvals(parent_id, student_id, approved_by, reason)
    VALUES(p_parent_id, p_student_id, p_actor_id, btrim(p_reason)) ON CONFLICT DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.approve_family_link(uuid,uuid,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_family_link(uuid,uuid,uuid,text) TO service_role;

-- Browser tokens must not bypass the administrative linking workflow.
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.students FROM anon, authenticated;
GRANT SELECT ON public.students TO authenticated;
DROP POLICY IF EXISTS student_family_read ON public.students;
CREATE POLICY student_family_read ON public.students FOR SELECT TO authenticated
  USING (user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_active));

-- A conversation and its first message/notifications are committed together.
-- Caller identity is provided only by the authenticated server route, never JSON.
CREATE FUNCTION public.create_authorized_message_thread(
  p_actor_id uuid, p_member_id uuid, p_recipients uuid[], p_subject text, p_content text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE actor_role text; member_role text; recipient uuid; new_thread public.message_threads; new_message public.messages;
BEGIN
  IF p_recipients IS NULL OR cardinality(p_recipients) NOT BETWEEN 1 AND 20
    OR p_subject IS NULL OR length(btrim(p_subject)) NOT BETWEEN 1 AND 255
    OR p_content IS NULL OR length(btrim(p_content)) NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION 'Invalid message' USING ERRCODE = '22023';
  END IF;
  PERFORM id FROM public.profiles WHERE id = ANY(array_append(array_append(p_recipients, p_actor_id), p_member_id))
    ORDER BY id FOR SHARE;
  SELECT role INTO actor_role FROM public.profiles WHERE id = p_actor_id AND is_active;
  SELECT role INTO member_role FROM public.profiles WHERE id = p_member_id AND is_active;
  IF actor_role = 'PARENT' AND member_role = 'STUDENT' THEN
    PERFORM user_id FROM public.students WHERE user_id = p_member_id AND parents_linked = p_actor_id FOR SHARE;
    IF NOT FOUND OR NOT EXISTS (
      SELECT 1 FROM public.family_link_approvals WHERE parent_id = p_actor_id AND student_id = p_member_id
    ) THEN RAISE EXCEPTION 'Family membership required' USING ERRCODE = '42501'; END IF;
  ELSIF p_actor_id IS DISTINCT FROM p_member_id OR actor_role IS NULL OR actor_role NOT IN ('TUTOR', 'STUDENT') THEN
    RAISE EXCEPTION 'Message identity refused' USING ERRCODE = '42501';
  END IF;
  FOREACH recipient IN ARRAY p_recipients LOOP
    IF recipient IS NULL OR recipient = p_member_id OR NOT EXISTS (
      SELECT 1 FROM public.profiles WHERE id = recipient AND is_active
        AND role::text = CASE WHEN member_role = 'TUTOR' THEN 'STUDENT' ELSE 'TUTOR' END
    ) THEN RAISE EXCEPTION 'Recipient refused' USING ERRCODE = '42501'; END IF;
    PERFORM id FROM public.tutor_student_assignments WHERE is_active
      AND tutor_id = CASE WHEN member_role = 'TUTOR' THEN p_member_id ELSE recipient END
      AND student_id = CASE WHEN member_role = 'TUTOR' THEN recipient ELSE p_member_id END FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Active assignment required' USING ERRCODE = '42501'; END IF;
  END LOOP;
  INSERT INTO public.message_threads(subject, created_by, is_active)
    VALUES(btrim(p_subject), p_actor_id, true) RETURNING * INTO new_thread;
  INSERT INTO public.message_thread_participants(thread_id, user_id)
    SELECT new_thread.id, id FROM (SELECT DISTINCT unnest(array_append(p_recipients, p_member_id)) AS id) p;
  INSERT INTO public.messages(thread_id, sender_id, content, is_read)
    VALUES(new_thread.id, p_member_id, btrim(p_content), false) RETURNING * INTO new_message;
  INSERT INTO public.notifications(user_id, type, title, message, data)
    SELECT DISTINCT id, 'MESSAGE'::public.notification_type, 'Nouveau message', 'Nouveau fil : ' || btrim(p_subject),
      jsonb_build_object('thread_id', new_thread.id, 'sender_id', p_member_id) FROM unnest(p_recipients) id;
  RETURN jsonb_build_object('thread', to_jsonb(new_thread), 'message', to_jsonb(new_message));
END;
$$;
REVOKE ALL ON FUNCTION public.create_authorized_message_thread(uuid,uuid,uuid[],text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_authorized_message_thread(uuid,uuid,uuid[],text,text) TO service_role;

-- Restrictive policies are combined with existing membership policies, including
-- Realtime reads, so a deactivated account cannot use a surviving Supabase JWT.
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_thread_participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY active_message_account ON public.messages AS RESTRICTIVE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_active))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_active));
CREATE POLICY active_thread_account ON public.message_threads AS RESTRICTIVE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_active));
CREATE POLICY active_thread_member ON public.message_thread_participants AS RESTRICTIVE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_active));
REVOKE ALL ON public.message_threads, public.message_thread_participants, public.messages FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.message_threads, public.message_thread_participants, public.messages FROM authenticated;
GRANT SELECT ON public.message_threads, public.message_thread_participants, public.messages TO authenticated;
-- All message writes go through the checked server API. Browser subscriptions remain read-only.
COMMIT;
