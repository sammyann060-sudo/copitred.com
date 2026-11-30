-- CopiChat data model: separate from copitred Trade data and guarded by room membership.
CREATE TABLE IF NOT EXISTS public.copichat_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('group', 'direct')),
  direct_key TEXT UNIQUE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT copichat_rooms_direct_key_kind CHECK (
    (kind = 'direct' AND direct_key IS NOT NULL) OR (kind = 'group' AND direct_key IS NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.copichat_members (
  room_id UUID NOT NULL REFERENCES public.copichat_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  member_role TEXT NOT NULL DEFAULT 'member' CHECK (member_role IN ('owner', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.copichat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.copichat_rooms(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content TEXT NOT NULL DEFAULT '',
  media_path TEXT,
  media_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT copichat_messages_content_present CHECK (length(content) > 0 OR media_path IS NOT NULL),
  CONSTRAINT copichat_messages_media_pair CHECK ((media_path IS NULL) = (media_type IS NULL)),
  CONSTRAINT copichat_messages_content_limit CHECK (length(content) <= 4000),
  CONSTRAINT copichat_messages_media_type CHECK (media_type IS NULL OR media_type IN ('image', 'audio'))
);

CREATE INDEX IF NOT EXISTS copichat_members_user_idx ON public.copichat_members(user_id, room_id);
CREATE INDEX IF NOT EXISTS copichat_messages_room_time_idx ON public.copichat_messages(room_id, created_at);

CREATE OR REPLACE FUNCTION public.copichat_is_member(_room UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.copichat_members
    WHERE room_id = _room AND user_id = auth.uid()
  );
$$;
REVOKE ALL ON FUNCTION public.copichat_is_member(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_is_member(UUID) TO authenticated;

ALTER TABLE public.copichat_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.copichat_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.copichat_messages ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.copichat_rooms, public.copichat_members, public.copichat_messages TO authenticated;
GRANT INSERT ON public.copichat_messages TO authenticated;
GRANT ALL ON public.copichat_rooms, public.copichat_members, public.copichat_messages TO service_role;

DROP POLICY IF EXISTS copichat_rooms_member_read ON public.copichat_rooms;
CREATE POLICY copichat_rooms_member_read ON public.copichat_rooms
  FOR SELECT TO authenticated
  USING (public.copichat_is_member(id));

DROP POLICY IF EXISTS copichat_members_same_room_read ON public.copichat_members;
CREATE POLICY copichat_members_same_room_read ON public.copichat_members
  FOR SELECT TO authenticated
  USING (public.copichat_is_member(room_id));

DROP POLICY IF EXISTS copichat_messages_member_read ON public.copichat_messages;
CREATE POLICY copichat_messages_member_read ON public.copichat_messages
  FOR SELECT TO authenticated
  USING (public.copichat_is_member(room_id));

DROP POLICY IF EXISTS copichat_messages_member_send ON public.copichat_messages;
CREATE POLICY copichat_messages_member_send ON public.copichat_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND public.copichat_is_member(room_id)
  );

CREATE OR REPLACE FUNCTION public.copichat_list_users()
RETURNS TABLE(user_id UUID, display_name TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id, COALESCE(NULLIF(trim(p.full_name), ''), 'CopiChat member')
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE auth.uid() IS NOT NULL AND u.id <> auth.uid()
  ORDER BY 2;
$$;

CREATE OR REPLACE FUNCTION public.copichat_open_direct(_other_user UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me UUID := auth.uid();
  room_uuid UUID;
  pair_key TEXT;
BEGIN
  IF me IS NULL OR _other_user IS NULL OR _other_user = me THEN
    RAISE EXCEPTION 'Choose another CopiChat user';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = _other_user) THEN
    RAISE EXCEPTION 'CopiChat user not found';
  END IF;

  pair_key := least(me, _other_user)::TEXT || ':' || greatest(me, _other_user)::TEXT;
  INSERT INTO public.copichat_rooms (name, kind, direct_key, created_by)
  VALUES ('Direct message', 'direct', pair_key, me)
  ON CONFLICT (direct_key) DO UPDATE SET direct_key = EXCLUDED.direct_key
  RETURNING id INTO room_uuid;

  INSERT INTO public.copichat_members (room_id, user_id, member_role)
  VALUES (room_uuid, me, 'member'), (room_uuid, _other_user, 'member')
  ON CONFLICT (room_id, user_id) DO NOTHING;
  RETURN room_uuid;
END;
$$;

CREATE OR REPLACE FUNCTION public.copichat_create_group(_name TEXT, _member_ids UUID[] DEFAULT '{}')
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me UUID := auth.uid();
  room_uuid UUID;
  group_name TEXT := trim(COALESCE(_name, ''));
BEGIN
  IF me IS NULL OR NOT public.has_role(me, 'admin') THEN
    RAISE EXCEPTION 'Admin access required to create a group';
  END IF;
  IF length(group_name) < 2 OR length(group_name) > 60 THEN
    RAISE EXCEPTION 'Group name must be between 2 and 60 characters';
  END IF;
  IF COALESCE(cardinality(_member_ids), 0) > 200 THEN
    RAISE EXCEPTION 'A group can have at most 200 members';
  END IF;

  INSERT INTO public.copichat_rooms (name, kind, created_by)
  VALUES (group_name, 'group', me)
  RETURNING id INTO room_uuid;

  INSERT INTO public.copichat_members (room_id, user_id, member_role)
  VALUES (room_uuid, me, 'owner');

  INSERT INTO public.copichat_members (room_id, user_id, member_role)
  SELECT room_uuid, u.id, 'member'
  FROM auth.users u
  WHERE u.id = ANY(COALESCE(_member_ids, '{}')) AND u.id <> me
  ON CONFLICT (room_id, user_id) DO NOTHING;

  RETURN room_uuid;
END;
$$;

REVOKE ALL ON FUNCTION public.copichat_list_users() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_open_direct(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_create_group(TEXT, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_list_users() TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_open_direct(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_create_group(TEXT, UUID[]) TO authenticated;

-- Keep uploads private and require membership in the room encoded in the object path:
-- {room UUID}/{sender UUID}/{random file name}.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('copichat-media', 'copichat-media', false, 15728640,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg'])
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 15728640,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS copichat_media_member_read ON storage.objects;
CREATE POLICY copichat_media_member_read ON storage.objects
  FOR SELECT TO authenticated USING (
    bucket_id = 'copichat-media'
    AND public.copichat_is_member((storage.foldername(name))[1]::UUID)
  );

DROP POLICY IF EXISTS copichat_media_member_upload ON storage.objects;
CREATE POLICY copichat_media_member_upload ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'copichat-media'
    AND (storage.foldername(name))[2] = auth.uid()::TEXT
    AND public.copichat_is_member((storage.foldername(name))[1]::UUID)
  );

-- The existing support_messages table already powers Trade support. CopiChat admins
-- can answer in the same support inbox using the separately authenticated chat session.
DROP POLICY IF EXISTS copichat_support_admin_send ON public.support_messages;
CREATE POLICY copichat_support_admin_send ON public.support_messages
  FOR INSERT TO authenticated
  WITH CHECK (sender = 'admin' AND public.has_role(auth.uid(), 'admin'));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'copichat_messages') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.copichat_messages;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'copichat_members') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.copichat_members;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'support_messages') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.support_messages;
    END IF;
  END IF;
END $$;

-- CopiChat gets a distinct auth.users identity and is linked to its verified Trade identity.
CREATE TABLE IF NOT EXISTS public.copichat_accounts (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  trade_user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  trade_email TEXT NOT NULL,
  activated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- SQL Editor runs can stop partway through a migration. Upgrade the earlier
-- one-column table safely if it was created by a previous attempt. Such rows
-- were not separate CopiChat identities, so remove them rather than letting a
-- Trade login pass the CopiChat account check.
ALTER TABLE public.copichat_accounts
  ADD COLUMN IF NOT EXISTS trade_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.copichat_accounts
  ADD COLUMN IF NOT EXISTS trade_email TEXT;

DELETE FROM public.copichat_accounts
WHERE trade_user_id IS NULL OR trade_user_id = user_id;

UPDATE public.copichat_accounts a
SET trade_email = p.email
FROM public.profiles p
WHERE p.id = a.trade_user_id
  AND a.trade_email IS NULL;

DELETE FROM public.copichat_accounts WHERE trade_email IS NULL;

ALTER TABLE public.copichat_accounts
  ALTER COLUMN trade_user_id SET NOT NULL,
  ALTER COLUMN trade_email SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS copichat_accounts_trade_user_idx
  ON public.copichat_accounts(trade_user_id);

ALTER TABLE public.copichat_accounts ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.copichat_accounts TO authenticated;
GRANT ALL ON public.copichat_accounts TO service_role;

DROP POLICY IF EXISTS copichat_accounts_self_read ON public.copichat_accounts;
CREATE POLICY copichat_accounts_self_read ON public.copichat_accounts
  FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.copichat_has_account()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.copichat_accounts WHERE user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.copichat_is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.copichat_accounts a
    JOIN public.user_roles r ON r.user_id = a.trade_user_id
    WHERE a.user_id = auth.uid() AND r.role IN ('admin', 'super_admin')
  );
$$;

REVOKE ALL ON FUNCTION public.copichat_has_account() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_has_account() TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_is_admin() TO authenticated;

-- All messaging stays limited to activated CopiChat accounts.
CREATE OR REPLACE FUNCTION public.copichat_is_member(_room UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.copichat_members m
    JOIN public.copichat_accounts a ON a.user_id = m.user_id
    WHERE m.room_id = _room AND m.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.copichat_list_users()
RETURNS TABLE(user_id UUID, display_name TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id, COALESCE(NULLIF(trim(p.full_name), ''), 'CopiChat member')
  FROM auth.users u
  JOIN public.copichat_accounts chat_account ON chat_account.user_id = u.id
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE public.copichat_has_account() AND u.id <> auth.uid()
  ORDER BY 2;
$$;

CREATE OR REPLACE FUNCTION public.copichat_open_direct(_other_user UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me UUID := auth.uid();
  room_uuid UUID;
  pair_key TEXT;
BEGIN
  IF me IS NULL OR NOT public.copichat_has_account() OR _other_user IS NULL OR _other_user = me THEN
    RAISE EXCEPTION 'Choose another active CopiChat user';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.copichat_accounts WHERE user_id = _other_user) THEN
    RAISE EXCEPTION 'CopiChat user not found';
  END IF;

  pair_key := least(me, _other_user)::TEXT || ':' || greatest(me, _other_user)::TEXT;
  INSERT INTO public.copichat_rooms (name, kind, direct_key, created_by)
  VALUES ('Direct message', 'direct', pair_key, me)
  ON CONFLICT (direct_key) DO UPDATE SET direct_key = EXCLUDED.direct_key
  RETURNING id INTO room_uuid;

  INSERT INTO public.copichat_members (room_id, user_id, member_role)
  VALUES (room_uuid, me, 'member'), (room_uuid, _other_user, 'member')
  ON CONFLICT (room_id, user_id) DO NOTHING;
  RETURN room_uuid;
END;
$$;

CREATE OR REPLACE FUNCTION public.copichat_create_group(_name TEXT, _member_ids UUID[] DEFAULT '{}')
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me UUID := auth.uid();
  room_uuid UUID;
  group_name TEXT := trim(COALESCE(_name, ''));
BEGIN
  IF me IS NULL OR NOT public.copichat_has_account() OR NOT public.copichat_is_admin() THEN
    RAISE EXCEPTION 'An active CopiChat admin account is required to create a group';
  END IF;
  IF length(group_name) < 2 OR length(group_name) > 60 THEN
    RAISE EXCEPTION 'Group name must be between 2 and 60 characters';
  END IF;
  IF COALESCE(cardinality(_member_ids), 0) > 200 THEN
    RAISE EXCEPTION 'A group can have at most 200 members';
  END IF;

  INSERT INTO public.copichat_rooms (name, kind, created_by)
  VALUES (group_name, 'group', me)
  RETURNING id INTO room_uuid;

  INSERT INTO public.copichat_members (room_id, user_id, member_role)
  VALUES (room_uuid, me, 'owner');

  INSERT INTO public.copichat_members (room_id, user_id, member_role)
  SELECT room_uuid, u.id, 'member'
  FROM unnest(COALESCE(_member_ids, '{}'::UUID[])) AS selected(user_id)
  JOIN public.copichat_accounts account ON account.user_id = selected.user_id
  JOIN auth.users u ON u.id = selected.user_id
  WHERE u.id <> me
  ON CONFLICT (room_id, user_id) DO NOTHING;

  RETURN room_uuid;
END;
$$;

REVOKE ALL ON FUNCTION public.copichat_list_users() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_open_direct(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_create_group(TEXT, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_list_users() TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_open_direct(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_create_group(TEXT, UUID[]) TO authenticated;
