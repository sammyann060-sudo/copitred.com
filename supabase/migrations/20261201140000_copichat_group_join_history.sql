-- Persistent group membership notices and hide group messages sent before
-- the current member joined. Direct message history is unaffected.
ALTER TABLE public.copichat_messages
  ADD COLUMN IF NOT EXISTS message_type TEXT NOT NULL DEFAULT 'user';
ALTER TABLE public.copichat_messages DROP CONSTRAINT IF EXISTS copichat_messages_message_type_check;
ALTER TABLE public.copichat_messages ADD CONSTRAINT copichat_messages_message_type_check
  CHECK (message_type IN ('user', 'system'));

DROP POLICY IF EXISTS copichat_messages_member_read ON public.copichat_messages;
CREATE POLICY copichat_messages_member_read ON public.copichat_messages
  FOR SELECT TO authenticated USING (
    public.copichat_is_member(room_id)
    AND (
      NOT EXISTS (
        SELECT 1 FROM public.copichat_rooms r
        WHERE r.id = copichat_messages.room_id AND r.kind = 'group'
      )
      OR EXISTS (
        SELECT 1 FROM public.copichat_members m
        WHERE m.room_id = copichat_messages.room_id
          AND m.user_id = auth.uid()
          AND m.joined_at <= copichat_messages.created_at
      )
    )
  );

DROP POLICY IF EXISTS copichat_messages_member_send ON public.copichat_messages;
CREATE POLICY copichat_messages_member_send ON public.copichat_messages
  FOR INSERT TO authenticated WITH CHECK (
    sender_id = auth.uid()
    AND message_type = 'user'
    AND public.copichat_is_member(room_id)
  );

CREATE OR REPLACE FUNCTION public.copichat_record_group_join()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  room_kind TEXT;
  member_nickname TEXT;
BEGIN
  SELECT kind INTO room_kind FROM public.copichat_rooms WHERE id = NEW.room_id;
  IF room_kind IS DISTINCT FROM 'group' THEN RETURN NEW; END IF;
  SELECT nickname INTO member_nickname FROM public.copichat_profiles WHERE user_id = NEW.user_id;
  INSERT INTO public.copichat_messages(room_id, sender_id, content, message_type, created_at)
  VALUES (
    NEW.room_id,
    NEW.user_id,
    COALESCE(member_nickname, 'A member') || ' joined the group.',
    'system',
    GREATEST(now(), NEW.joined_at)
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS copichat_group_join_notice ON public.copichat_members;
CREATE TRIGGER copichat_group_join_notice
  AFTER INSERT ON public.copichat_members
  FOR EACH ROW EXECUTE FUNCTION public.copichat_record_group_join();

-- Do not let moderators delete permanent join history notices.
DROP POLICY IF EXISTS copichat_messages_moderator_delete ON public.copichat_messages;
CREATE POLICY copichat_messages_moderator_delete ON public.copichat_messages
  FOR DELETE TO authenticated USING (
    message_type = 'user'
    AND public.copichat_has_account()
    AND (
      public.copichat_is_admin()
      OR EXISTS (
        SELECT 1 FROM public.copichat_rooms r
        JOIN public.copichat_members m ON m.room_id = r.id
        WHERE r.id = copichat_messages.room_id
          AND r.kind = 'group'
          AND m.user_id = auth.uid()
          AND m.member_role IN ('owner', 'admin')
      )
    )
  );

CREATE OR REPLACE FUNCTION public.copichat_delete_message(_message UUID)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  target_room UUID;
  target_kind TEXT;
  target_type TEXT;
  attachment_path TEXT;
BEGIN
  IF NOT public.copichat_has_account() THEN
    RAISE EXCEPTION 'An active CopiChat account is required';
  END IF;
  SELECT r.id, r.kind, m.message_type INTO target_room, target_kind, target_type
  FROM public.copichat_messages m
  JOIN public.copichat_rooms r ON r.id = m.room_id
  WHERE m.id = _message;
  IF target_room IS NULL THEN RAISE EXCEPTION 'Message not found'; END IF;
  IF target_type = 'system' THEN RAISE EXCEPTION 'Group join notices cannot be deleted'; END IF;
  IF NOT public.copichat_is_admin() AND NOT (
    target_kind = 'group' AND EXISTS (
      SELECT 1 FROM public.copichat_members m
      WHERE m.room_id = target_room AND m.user_id = auth.uid()
        AND m.member_role IN ('owner', 'admin')
    )
  ) THEN RAISE EXCEPTION 'Only an app admin or this group admin can delete this message'; END IF;
  DELETE FROM public.copichat_messages WHERE id = _message
    RETURNING media_path INTO attachment_path;
  RETURN attachment_path;
END;
$$;

CREATE OR REPLACE FUNCTION public.copichat_admin_recent_messages(_limit INTEGER DEFAULT 100)
RETURNS TABLE(
  id UUID,
  room_id UUID,
  room_name TEXT,
  room_kind TEXT,
  sender_id UUID,
  sender_nickname TEXT,
  content TEXT,
  media_type TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.copichat_has_account() OR NOT public.copichat_is_admin() THEN
    RAISE EXCEPTION 'CopiChat app admin access required';
  END IF;
  RETURN QUERY
  SELECT m.id, m.room_id, r.name, r.kind, m.sender_id,
    COALESCE(p.nickname, 'CopiChat member'), m.content, m.media_type, m.created_at
  FROM public.copichat_messages m
  JOIN public.copichat_rooms r ON r.id = m.room_id
  LEFT JOIN public.copichat_profiles p ON p.user_id = m.sender_id
  WHERE m.message_type = 'user'
  ORDER BY m.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(_limit, 100), 1), 200);
END;
$$;

CREATE OR REPLACE FUNCTION public.copichat_get_unread_counts()
RETURNS TABLE(room_id UUID, unread_count BIGINT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT m.room_id, count(*)::BIGINT
  FROM public.copichat_messages m
  JOIN public.copichat_members membership
    ON membership.room_id = m.room_id
   AND membership.user_id = auth.uid()
  JOIN public.copichat_rooms room ON room.id = m.room_id
  LEFT JOIN public.copichat_room_reads r
    ON r.room_id = m.room_id AND r.user_id = auth.uid()
  WHERE public.copichat_has_account()
    AND m.sender_id <> auth.uid()
    AND m.created_at > COALESCE(r.last_read_at, '-infinity'::TIMESTAMPTZ)
    AND (room.kind <> 'group' OR m.created_at >= membership.joined_at)
  GROUP BY m.room_id;
$$;
