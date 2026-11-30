-- CopiChat profiles, friend discovery, and moderated group joining.
CREATE TABLE IF NOT EXISTS public.copichat_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL,
  chat_number TEXT NOT NULL UNIQUE,
  avatar_path TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT copichat_profiles_nickname_length CHECK (char_length(nickname) BETWEEN 2 AND 30)
);

ALTER TABLE public.copichat_profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT, UPDATE ON public.copichat_profiles TO authenticated;
GRANT ALL ON public.copichat_profiles TO service_role;

DROP POLICY IF EXISTS copichat_profile_self_read ON public.copichat_profiles;
CREATE POLICY copichat_profile_self_read ON public.copichat_profiles
  FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS copichat_profile_self_update ON public.copichat_profiles;
CREATE POLICY copichat_profile_self_update ON public.copichat_profiles
  FOR UPDATE TO authenticated USING (user_id = auth.uid() AND public.copichat_has_account())
  WITH CHECK (user_id = auth.uid() AND public.copichat_has_account());

CREATE OR REPLACE FUNCTION public.copichat_create_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  nickname_value TEXT;
  number_value TEXT;
BEGIN
  IF COALESCE(NEW.raw_user_meta_data->>'copichat_account', 'false') <> 'true' THEN
    RETURN NEW;
  END IF;
  nickname_value := left(trim(COALESCE(NULLIF(NEW.raw_user_meta_data->>'nickname', ''), NULLIF(NEW.raw_user_meta_data->>'full_name', ''), 'CopiChat member')), 30);
  IF char_length(nickname_value) < 2 THEN nickname_value := 'Chat member'; END IF;
  LOOP
    number_value := 'CP' || lpad(floor(random() * 100000000)::bigint::text, 8, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.copichat_profiles WHERE chat_number = number_value);
  END LOOP;
  INSERT INTO public.copichat_profiles(user_id, nickname, chat_number)
  VALUES (NEW.id, nickname_value, number_value)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS copichat_profile_after_auth_insert ON auth.users;
CREATE TRIGGER copichat_profile_after_auth_insert
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.copichat_create_profile();

DO $$
DECLARE
  account_row RECORD;
  number_value TEXT;
  nickname_value TEXT;
BEGIN
  FOR account_row IN
    SELECT a.user_id, u.raw_user_meta_data, p.full_name
    FROM public.copichat_accounts a
    JOIN auth.users u ON u.id = a.user_id
    LEFT JOIN public.profiles p ON p.id = a.trade_user_id
    LEFT JOIN public.copichat_profiles cp ON cp.user_id = a.user_id
    WHERE cp.user_id IS NULL
  LOOP
    nickname_value := left(trim(COALESCE(NULLIF(account_row.raw_user_meta_data->>'nickname', ''), NULLIF(account_row.raw_user_meta_data->>'full_name', ''), account_row.full_name, 'CopiChat member')), 30);
    IF char_length(nickname_value) < 2 THEN nickname_value := 'Chat member'; END IF;
    LOOP
      number_value := 'CP' || lpad(floor(random() * 100000000)::bigint::text, 8, '0');
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.copichat_profiles WHERE chat_number = number_value);
    END LOOP;
    INSERT INTO public.copichat_profiles(user_id, nickname, chat_number)
    VALUES (account_row.user_id, nickname_value, number_value)
    ON CONFLICT (user_id) DO NOTHING;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.copichat_validate_profile_update()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.user_id <> OLD.user_id OR NEW.chat_number <> OLD.chat_number THEN
    RAISE EXCEPTION 'CopiChat user numbers cannot be changed';
  END IF;
  NEW.nickname := trim(NEW.nickname);
  IF char_length(NEW.nickname) < 2 OR char_length(NEW.nickname) > 30 THEN
    RAISE EXCEPTION 'Nickname must be between 2 and 30 characters';
  END IF;
  IF NEW.avatar_path IS NOT NULL AND split_part(NEW.avatar_path, '/', 1) <> auth.uid()::TEXT THEN
    RAISE EXCEPTION 'You can only set your own CopiChat profile photo';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS copichat_profile_validate_update ON public.copichat_profiles;
CREATE TRIGGER copichat_profile_validate_update BEFORE UPDATE ON public.copichat_profiles
  FOR EACH ROW EXECUTE FUNCTION public.copichat_validate_profile_update();

CREATE TABLE IF NOT EXISTS public.copichat_friend_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES public.copichat_accounts(user_id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.copichat_accounts(user_id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT copichat_friend_request_not_self CHECK (sender_id <> recipient_id),
  UNIQUE(sender_id, recipient_id)
);
ALTER TABLE public.copichat_friend_requests ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.copichat_friend_requests TO authenticated;
GRANT ALL ON public.copichat_friend_requests TO service_role;
DROP POLICY IF EXISTS copichat_friend_request_participant_read ON public.copichat_friend_requests;
CREATE POLICY copichat_friend_request_participant_read ON public.copichat_friend_requests
  FOR SELECT TO authenticated USING (sender_id = auth.uid() OR recipient_id = auth.uid());
DROP POLICY IF EXISTS copichat_friend_request_send ON public.copichat_friend_requests;
CREATE POLICY copichat_friend_request_send ON public.copichat_friend_requests
  FOR INSERT TO authenticated WITH CHECK (
    sender_id = auth.uid() AND public.copichat_has_account()
    AND EXISTS (SELECT 1 FROM public.copichat_accounts a WHERE a.user_id = recipient_id)
  );
DROP POLICY IF EXISTS copichat_friend_request_recipient_update ON public.copichat_friend_requests;

CREATE TABLE IF NOT EXISTS public.copichat_group_join_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.copichat_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.copichat_accounts(user_id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(room_id, user_id)
);
ALTER TABLE public.copichat_group_join_requests ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.copichat_group_join_requests TO authenticated;
GRANT ALL ON public.copichat_group_join_requests TO service_role;
DROP POLICY IF EXISTS copichat_join_request_participant_read ON public.copichat_group_join_requests;
CREATE POLICY copichat_join_request_participant_read ON public.copichat_group_join_requests
  FOR SELECT TO authenticated USING (
    user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.copichat_members m
      WHERE m.room_id = copichat_group_join_requests.room_id
        AND m.user_id = auth.uid() AND m.member_role IN ('owner', 'admin')
    )
  );

-- Add group-level admins while retaining the original owner/member roles.
ALTER TABLE public.copichat_members DROP CONSTRAINT IF EXISTS copichat_members_member_role_check;
ALTER TABLE public.copichat_members ADD CONSTRAINT copichat_members_member_role_check
  CHECK (member_role IN ('owner', 'admin', 'member'));

CREATE OR REPLACE FUNCTION public.copichat_list_users(_query TEXT DEFAULT '')
RETURNS TABLE(user_id UUID, display_name TEXT, chat_number TEXT, avatar_path TEXT, is_friend BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p.user_id, p.nickname, p.chat_number, p.avatar_path,
    EXISTS (
      SELECT 1 FROM public.copichat_friend_requests f
      WHERE f.status = 'accepted'
        AND ((f.sender_id = auth.uid() AND f.recipient_id = p.user_id)
          OR (f.recipient_id = auth.uid() AND f.sender_id = p.user_id))
    ) AS is_friend
  FROM public.copichat_profiles p
  JOIN public.copichat_accounts a ON a.user_id = p.user_id
  WHERE public.copichat_has_account() AND p.user_id <> auth.uid()
    AND (
      COALESCE(trim(_query), '') = ''
      OR p.chat_number ILIKE '%' || trim(_query) || '%'
      OR p.nickname ILIKE '%' || trim(_query) || '%'
    )
  ORDER BY p.nickname LIMIT 50;
$$;

CREATE OR REPLACE FUNCTION public.copichat_list_groups(_query TEXT DEFAULT '')
RETURNS TABLE(room_id UUID, room_name TEXT, member_count BIGINT, requested BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT r.id, r.name,
    (SELECT count(*) FROM public.copichat_members m WHERE m.room_id = r.id),
    EXISTS (SELECT 1 FROM public.copichat_group_join_requests q
      WHERE q.room_id = r.id AND q.user_id = auth.uid() AND q.status = 'pending')
  FROM public.copichat_rooms r
  WHERE r.kind = 'group' AND public.copichat_has_account()
    AND r.name ILIKE '%' || trim(COALESCE(_query, '')) || '%'
    AND NOT public.copichat_is_member(r.id)
  ORDER BY r.name LIMIT 50;
$$;

-- Remove the earlier unfiltered directory function so Trade-only accounts are not exposed.
DROP FUNCTION IF EXISTS public.copichat_list_users();

CREATE OR REPLACE FUNCTION public.copichat_request_group_join(_room UUID)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE request_uuid UUID;
BEGIN
  IF NOT public.copichat_has_account() OR public.copichat_is_member(_room)
    OR NOT EXISTS (SELECT 1 FROM public.copichat_rooms WHERE id = _room AND kind = 'group') THEN
    RAISE EXCEPTION 'This group is unavailable or you are already a member';
  END IF;
  INSERT INTO public.copichat_group_join_requests(room_id, user_id, status)
  VALUES (_room, auth.uid(), 'pending')
  ON CONFLICT (room_id, user_id) DO UPDATE SET status = 'pending', updated_at = now()
  RETURNING id INTO request_uuid;
  RETURN request_uuid;
END;
$$;

CREATE OR REPLACE FUNCTION public.copichat_review_group_join(_request UUID, _accept BOOLEAN)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  request_row public.copichat_group_join_requests%ROWTYPE;
  me UUID := auth.uid();
BEGIN
  SELECT * INTO request_row FROM public.copichat_group_join_requests WHERE id = _request FOR UPDATE;
  IF NOT FOUND OR request_row.status <> 'pending' THEN RAISE EXCEPTION 'Join request is no longer pending'; END IF;
  IF NOT (public.copichat_is_admin() OR EXISTS (
    SELECT 1 FROM public.copichat_members m
    WHERE m.room_id = request_row.room_id AND m.user_id = me AND m.member_role IN ('owner', 'admin')
  )) THEN RAISE EXCEPTION 'Only a group admin can review join requests'; END IF;
  UPDATE public.copichat_group_join_requests
  SET status = CASE WHEN _accept THEN 'accepted' ELSE 'declined' END, updated_at = now()
  WHERE id = _request;
  IF _accept THEN
    INSERT INTO public.copichat_members(room_id, user_id, member_role)
    VALUES (request_row.room_id, request_row.user_id, 'member')
    ON CONFLICT (room_id, user_id) DO NOTHING;
  END IF;
  RETURN request_row.room_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.copichat_get_friend_requests()
RETURNS TABLE(id UUID, sender_id UUID, recipient_id UUID, status TEXT, created_at TIMESTAMPTZ,
  sender_nickname TEXT, sender_number TEXT, recipient_nickname TEXT, recipient_number TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT f.id, f.sender_id, f.recipient_id, f.status, f.created_at,
    s.nickname, s.chat_number, r.nickname, r.chat_number
  FROM public.copichat_friend_requests f
  JOIN public.copichat_profiles s ON s.user_id = f.sender_id
  JOIN public.copichat_profiles r ON r.user_id = f.recipient_id
  WHERE public.copichat_has_account() AND (f.sender_id = auth.uid() OR f.recipient_id = auth.uid())
  ORDER BY f.created_at DESC LIMIT 100;
$$;

CREATE OR REPLACE FUNCTION public.copichat_get_group_join_requests(_room UUID DEFAULT NULL)
RETURNS TABLE(id UUID, room_id UUID, user_id UUID, status TEXT, created_at TIMESTAMPTZ,
  room_name TEXT, nickname TEXT, chat_number TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT q.id, q.room_id, q.user_id, q.status, q.created_at, r.name, p.nickname, p.chat_number
  FROM public.copichat_group_join_requests q
  JOIN public.copichat_rooms r ON r.id = q.room_id
  JOIN public.copichat_profiles p ON p.user_id = q.user_id
  WHERE public.copichat_has_account() AND q.status = 'pending'
    AND (_room IS NULL OR q.room_id = _room)
    AND (public.copichat_is_admin() OR EXISTS (
      SELECT 1 FROM public.copichat_members m
      WHERE m.room_id = q.room_id AND m.user_id = auth.uid() AND m.member_role IN ('owner', 'admin')
    ))
  ORDER BY q.created_at LIMIT 100;
$$;

CREATE OR REPLACE FUNCTION public.copichat_send_friend_request(_target UUID)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE request_uuid UUID;
BEGIN
  IF NOT public.copichat_has_account() OR _target = auth.uid()
    OR NOT EXISTS (SELECT 1 FROM public.copichat_accounts WHERE user_id = _target) THEN
    RAISE EXCEPTION 'CopiChat friend not found';
  END IF;
  IF EXISTS (SELECT 1 FROM public.copichat_friend_requests
    WHERE status = 'accepted' AND ((sender_id = auth.uid() AND recipient_id = _target)
      OR (sender_id = _target AND recipient_id = auth.uid()))) THEN
    RAISE EXCEPTION 'You are already friends';
  END IF;
  INSERT INTO public.copichat_friend_requests(sender_id, recipient_id)
  VALUES (auth.uid(), _target)
  ON CONFLICT (sender_id, recipient_id) DO UPDATE SET status = 'pending', updated_at = now()
  RETURNING id INTO request_uuid;
  RETURN request_uuid;
END;
$$;

CREATE OR REPLACE FUNCTION public.copichat_review_friend_request(_request UUID, _accept BOOLEAN)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  request_row public.copichat_friend_requests%ROWTYPE;
  room_uuid UUID;
BEGIN
  SELECT * INTO request_row FROM public.copichat_friend_requests WHERE id = _request FOR UPDATE;
  IF NOT FOUND OR request_row.recipient_id <> auth.uid() OR request_row.status <> 'pending' THEN
    RAISE EXCEPTION 'Friend request is unavailable';
  END IF;
  UPDATE public.copichat_friend_requests
  SET status = CASE WHEN _accept THEN 'accepted' ELSE 'declined' END, updated_at = now()
  WHERE id = _request;
  IF _accept THEN
    room_uuid := public.copichat_open_direct(request_row.sender_id);
    RETURN room_uuid;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.copichat_list_users(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_list_groups(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_request_group_join(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_review_group_join(UUID, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_get_friend_requests() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_get_group_join_requests(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_send_friend_request(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_review_friend_request(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_list_users(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_list_groups(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_request_group_join(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_review_group_join(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_get_friend_requests() TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_get_group_join_requests(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_send_friend_request(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_review_friend_request(UUID, BOOLEAN) TO authenticated;

-- Public avatars reveal only the explicit CopiChat profile image. Each user may write only their own object.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('copichat-avatars', 'copichat-avatars', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 5242880, allowed_mime_types = EXCLUDED.allowed_mime_types;
DROP POLICY IF EXISTS copichat_avatar_upload ON storage.objects;
CREATE POLICY copichat_avatar_upload ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'copichat-avatars' AND (storage.foldername(name))[1] = auth.uid()::TEXT AND public.copichat_has_account());
DROP POLICY IF EXISTS copichat_avatar_update ON storage.objects;
CREATE POLICY copichat_avatar_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'copichat-avatars' AND (storage.foldername(name))[1] = auth.uid()::TEXT)
  WITH CHECK (bucket_id = 'copichat-avatars' AND (storage.foldername(name))[1] = auth.uid()::TEXT);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'copichat_friend_requests') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.copichat_friend_requests;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'copichat_group_join_requests') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.copichat_group_join_requests;
  END IF;
END $$;
