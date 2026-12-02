-- The content library has a full week of unique posts even at the fastest
-- supported setting. Signals and live market updates are additional slots.
UPDATE public.copichat_bots SET post_interval_hours = 2 WHERE post_interval_hours < 2;
ALTER TABLE public.copichat_bots DROP CONSTRAINT IF EXISTS copichat_bots_post_interval_hours_check;
ALTER TABLE public.copichat_bots ADD CONSTRAINT copichat_bots_post_interval_hours_check
  CHECK (post_interval_hours BETWEEN 2 AND 24);

CREATE OR REPLACE FUNCTION public.copichat_update_agent_settings(
  _post_interval_hours INTEGER,
  _news_enabled BOOLEAN,
  _trading_tips_enabled BOOLEAN,
  _motivation_enabled BOOLEAN,
  _auto_accept_join_requests BOOLEAN
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.copichat_is_admin() THEN RAISE EXCEPTION 'CopiChat app admin access required'; END IF;
  IF _post_interval_hours NOT BETWEEN 2 AND 24 THEN RAISE EXCEPTION 'Posting interval must be between 2 and 24 hours'; END IF;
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
