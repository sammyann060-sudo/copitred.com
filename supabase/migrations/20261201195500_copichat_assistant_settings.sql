ALTER TABLE public.copichat_bots
  ADD COLUMN IF NOT EXISTS post_interval_hours INTEGER NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS news_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS trading_tips_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS motivation_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auto_accept_join_requests BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.copichat_bots
  DROP CONSTRAINT IF EXISTS copichat_bots_post_interval_hours_check;
ALTER TABLE public.copichat_bots
  ADD CONSTRAINT copichat_bots_post_interval_hours_check
  CHECK (post_interval_hours BETWEEN 1 AND 24);

ALTER TABLE public.copichat_agent_runs
  ADD COLUMN IF NOT EXISTS run_slot TIMESTAMPTZ;
UPDATE public.copichat_agent_runs
SET run_slot = (run_date::TIMESTAMP AT TIME ZONE 'Africa/Nairobi')
  + CASE WHEN run_type = 'news' THEN INTERVAL '1 minute' ELSE INTERVAL '0 minutes' END
WHERE run_slot IS NULL;
ALTER TABLE public.copichat_agent_runs ALTER COLUMN run_slot SET NOT NULL;
ALTER TABLE public.copichat_agent_runs DROP CONSTRAINT IF EXISTS copichat_agent_runs_pkey;
ALTER TABLE public.copichat_agent_runs
  ADD CONSTRAINT copichat_agent_runs_pkey PRIMARY KEY(room_id, run_slot);
ALTER TABLE public.copichat_agent_runs DROP CONSTRAINT IF EXISTS copichat_agent_runs_run_type_check;
ALTER TABLE public.copichat_agent_runs ADD CONSTRAINT copichat_agent_runs_run_type_check
  CHECK (run_type IN ('motivation', 'news', 'trading_tip'));

CREATE OR REPLACE FUNCTION public.copichat_get_agent_settings()
RETURNS TABLE(
  post_interval_hours INTEGER,
  news_enabled BOOLEAN,
  trading_tips_enabled BOOLEAN,
  motivation_enabled BOOLEAN,
  auto_accept_join_requests BOOLEAN
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.copichat_is_admin() THEN RAISE EXCEPTION 'CopiChat app admin access required'; END IF;
  RETURN QUERY
  SELECT b.post_interval_hours, b.news_enabled, b.trading_tips_enabled,
    b.motivation_enabled, b.auto_accept_join_requests
  FROM public.copichat_bots b
  WHERE b.agent_key = 'primary' AND b.enabled;
END;
$$;

CREATE OR REPLACE FUNCTION public.copichat_update_agent_settings(
  _post_interval_hours INTEGER,
  _news_enabled BOOLEAN,
  _trading_tips_enabled BOOLEAN,
  _motivation_enabled BOOLEAN,
  _auto_accept_join_requests BOOLEAN
)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.copichat_is_admin() THEN RAISE EXCEPTION 'CopiChat app admin access required'; END IF;
  IF _post_interval_hours NOT BETWEEN 1 AND 24 THEN RAISE EXCEPTION 'Posting interval must be between 1 and 24 hours'; END IF;
  IF NOT (COALESCE(_news_enabled, false) OR COALESCE(_trading_tips_enabled, false) OR COALESCE(_motivation_enabled, false)) THEN
    RAISE EXCEPTION 'Enable at least one type of scheduled post';
  END IF;
  IF _auto_accept_join_requests IS NULL THEN RAISE EXCEPTION 'Choose whether join requests should be accepted automatically'; END IF;
  UPDATE public.copichat_bots
  SET post_interval_hours = _post_interval_hours,
      news_enabled = _news_enabled,
      trading_tips_enabled = _trading_tips_enabled,
      motivation_enabled = _motivation_enabled,
      auto_accept_join_requests = _auto_accept_join_requests
  WHERE agent_key = 'primary' AND enabled;
  IF NOT FOUND THEN RAISE EXCEPTION 'CopiChat Assistant has not been provisioned yet'; END IF;
  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.copichat_get_agent_settings() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_update_agent_settings(INTEGER, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_get_agent_settings() TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_update_agent_settings(INTEGER, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) TO authenticated;

-- Auto-approval is a platform-admin-controlled option and only applies in groups where the agent is a member.
CREATE OR REPLACE FUNCTION public.copichat_request_group_join(_room UUID)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  request_uuid UUID;
  should_accept BOOLEAN := false;
BEGIN
  IF NOT public.copichat_has_account() OR public.copichat_is_member(_room)
    OR NOT EXISTS (SELECT 1 FROM public.copichat_rooms WHERE id = _room AND kind = 'group') THEN
    RAISE EXCEPTION 'This group is unavailable or you are already a member';
  END IF;

  INSERT INTO public.copichat_group_join_requests(room_id, user_id, status)
  VALUES (_room, auth.uid(), 'pending')
  ON CONFLICT (room_id, user_id) DO UPDATE SET status = 'pending', updated_at = now()
  RETURNING id INTO request_uuid;

  SELECT b.auto_accept_join_requests AND EXISTS (
    SELECT 1 FROM public.copichat_members bm
    WHERE bm.room_id = _room AND bm.user_id = b.user_id
  ) INTO should_accept
  FROM public.copichat_bots b
  WHERE b.agent_key = 'primary' AND b.enabled;

  IF COALESCE(should_accept, false) THEN
    UPDATE public.copichat_group_join_requests
    SET status = 'accepted', updated_at = now()
    WHERE id = request_uuid;
    INSERT INTO public.copichat_members(room_id, user_id, member_role)
    VALUES (_room, auth.uid(), 'member')
    ON CONFLICT (room_id, user_id) DO NOTHING;
  END IF;
  RETURN request_uuid;
END;
$$;
REVOKE ALL ON FUNCTION public.copichat_request_group_join(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_request_group_join(UUID) TO authenticated;
