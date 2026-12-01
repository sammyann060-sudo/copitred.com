-- A CopiChat automation identity is a chat account, not a funded Trade client.
CREATE TABLE IF NOT EXISTS public.copichat_bots (
  agent_key TEXT PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.copichat_bots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.copichat_bots FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.copichat_bots TO service_role;

CREATE TABLE IF NOT EXISTS public.copichat_agent_runs (
  room_id UUID NOT NULL REFERENCES public.copichat_rooms(id) ON DELETE CASCADE,
  run_date DATE NOT NULL,
  run_type TEXT NOT NULL CHECK (run_type IN ('motivation', 'news')),
  message_id UUID REFERENCES public.copichat_messages(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(room_id, run_date, run_type)
);

ALTER TABLE public.copichat_agent_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.copichat_agent_runs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.copichat_agent_runs TO service_role;

-- Automation identities do not get a wallet or a Trade client role.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ref_code TEXT;
  referrer_uuid UUID;
  display_name TEXT;
BEGIN
  IF COALESCE(NEW.raw_user_meta_data->>'copichat_bot', 'false') = 'true' THEN
    RETURN NEW;
  END IF;

  display_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    split_part(NEW.email, '@', 1)
  );
  ref_code := public.gen_referral_code(display_name);

  IF NEW.raw_user_meta_data ? 'referred_by_code' THEN
    SELECT id INTO referrer_uuid FROM public.profiles
      WHERE referral_code = upper(NEW.raw_user_meta_data->>'referred_by_code');
  END IF;

  INSERT INTO public.profiles (id, email, full_name, phone, referral_code, referred_by)
  VALUES (
    NEW.id, NEW.email, COALESCE(display_name, ''), NEW.raw_user_meta_data->>'phone',
    ref_code, referrer_uuid
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.wallets (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'client') ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.copichat_has_account()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.copichat_accounts WHERE user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.copichat_bots WHERE user_id = auth.uid() AND enabled);
$$;

CREATE OR REPLACE FUNCTION public.copichat_is_member(_room UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT public.copichat_has_account()
    AND EXISTS (
      SELECT 1 FROM public.copichat_members
      WHERE room_id = _room AND user_id = auth.uid()
    );
$$;

REVOKE ALL ON FUNCTION public.copichat_has_account() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_is_member(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_has_account() TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_is_member(UUID) TO authenticated;

DROP FUNCTION IF EXISTS public.copichat_list_users(TEXT);
CREATE FUNCTION public.copichat_list_users(_query TEXT DEFAULT '')
RETURNS TABLE(user_id UUID, display_name TEXT, chat_number TEXT, avatar_path TEXT, is_friend BOOLEAN, is_bot BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p.user_id, p.nickname, p.chat_number, p.avatar_path,
    EXISTS (
      SELECT 1 FROM public.copichat_friend_requests f
      WHERE f.status = 'accepted'
        AND ((f.sender_id = auth.uid() AND f.recipient_id = p.user_id)
          OR (f.recipient_id = auth.uid() AND f.sender_id = p.user_id))
    ) AS is_friend,
    EXISTS (SELECT 1 FROM public.copichat_bots b WHERE b.user_id = p.user_id AND b.enabled) AS is_bot
  FROM public.copichat_profiles p
  WHERE public.copichat_has_account()
    AND p.user_id <> auth.uid()
    AND (
      EXISTS (SELECT 1 FROM public.copichat_accounts a WHERE a.user_id = p.user_id)
      OR EXISTS (SELECT 1 FROM public.copichat_bots b WHERE b.user_id = p.user_id AND b.enabled)
    )
    AND (
      COALESCE(trim(_query), '') = ''
      OR p.chat_number ILIKE '%' || trim(_query) || '%'
      OR p.nickname ILIKE '%' || trim(_query) || '%'
    )
  ORDER BY is_bot DESC, p.nickname
  LIMIT 50;
$$;
REVOKE ALL ON FUNCTION public.copichat_list_users(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_list_users(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.copichat_add_group_members(_room UUID, _member_ids UUID[])
RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  added_count INTEGER;
  requested_count INTEGER;
BEGIN
  IF NOT public.copichat_has_account() OR NOT EXISTS (
    SELECT 1 FROM public.copichat_rooms WHERE id = _room AND kind = 'group'
  ) THEN
    RAISE EXCEPTION 'Group not found';
  END IF;

  IF NOT (
    public.copichat_is_admin()
    OR EXISTS (
      SELECT 1 FROM public.copichat_members
      WHERE room_id = _room AND user_id = auth.uid() AND member_role IN ('owner', 'admin')
    )
  ) THEN
    RAISE EXCEPTION 'Only a group admin can add members';
  END IF;

  SELECT count(DISTINCT member_id)::INTEGER INTO requested_count
  FROM unnest(COALESCE(_member_ids, '{}'::UUID[])) AS selected(member_id);
  IF requested_count = 0 THEN RETURN 0; END IF;
  IF requested_count > 200 THEN RAISE EXCEPTION 'You can add at most 200 members at a time'; END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(COALESCE(_member_ids, '{}'::UUID[])) AS selected(member_id)
    WHERE NOT EXISTS (SELECT 1 FROM public.copichat_accounts a WHERE a.user_id = selected.member_id)
      AND NOT EXISTS (SELECT 1 FROM public.copichat_bots b WHERE b.user_id = selected.member_id AND b.enabled)
  ) THEN
    RAISE EXCEPTION 'Every selected person must have a CopiChat account';
  END IF;

  INSERT INTO public.copichat_members(room_id, user_id, member_role)
  SELECT _room, selected.member_id, 'member'
  FROM (SELECT DISTINCT member_id FROM unnest(COALESCE(_member_ids, '{}'::UUID[])) AS ids(member_id)) selected
  WHERE selected.member_id <> auth.uid()
  ON CONFLICT (room_id, user_id) DO NOTHING;
  GET DIAGNOSTICS added_count = ROW_COUNT;
  RETURN added_count;
END;
$$;
REVOKE ALL ON FUNCTION public.copichat_add_group_members(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_add_group_members(UUID, UUID[]) TO authenticated;

-- The bot welcomes new members only in rooms where an admin added it.
CREATE OR REPLACE FUNCTION public.copichat_record_group_join()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  room_kind TEXT;
  member_nickname TEXT;
  agent_id UUID;
BEGIN
  SELECT kind INTO room_kind FROM public.copichat_rooms WHERE id = NEW.room_id;
  IF room_kind IS DISTINCT FROM 'group' THEN RETURN NEW; END IF;
  SELECT nickname INTO member_nickname FROM public.copichat_profiles WHERE user_id = NEW.user_id;

  INSERT INTO public.copichat_messages(room_id, sender_id, content, message_type, created_at)
  VALUES (
    NEW.room_id, NEW.user_id,
    COALESCE(member_nickname, 'A member') || ' joined the group.',
    'system', GREATEST(now(), NEW.joined_at)
  );

  IF NOT EXISTS (SELECT 1 FROM public.copichat_bots WHERE user_id = NEW.user_id) THEN
    SELECT b.user_id INTO agent_id
    FROM public.copichat_bots b
    JOIN public.copichat_members bm ON bm.user_id = b.user_id AND bm.room_id = NEW.room_id
    WHERE b.enabled
    LIMIT 1;
    IF agent_id IS NOT NULL THEN
      INSERT INTO public.copichat_messages(room_id, sender_id, content, message_type, created_at)
      VALUES (
        NEW.room_id, agent_id,
        format('Welcome to %s, %s! 👋 Feel free to introduce yourself and join the conversation.',
          (SELECT name FROM public.copichat_rooms WHERE id = NEW.room_id), COALESCE(member_nickname, 'there')),
        'user', GREATEST(now(), NEW.joined_at) + interval '1 millisecond'
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.copichat_is_agent_member(_room UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.copichat_bots b
    JOIN public.copichat_members m ON m.user_id = b.user_id
    WHERE b.enabled AND m.room_id = _room
  );
$$;
REVOKE ALL ON FUNCTION public.copichat_is_agent_member(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_is_agent_member(UUID) TO authenticated;
