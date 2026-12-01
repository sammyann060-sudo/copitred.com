-- Allow group owners/admins to remove messages in their groups and app admins
-- to moderate messages across CopiChat. Authorization stays in the database.
GRANT DELETE ON public.copichat_messages TO authenticated;

DROP POLICY IF EXISTS copichat_messages_moderator_delete ON public.copichat_messages;
CREATE POLICY copichat_messages_moderator_delete ON public.copichat_messages
  FOR DELETE TO authenticated USING (
    public.copichat_has_account()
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

-- The admin center uses these SECURITY DEFINER functions so app admins can
-- review activity across rooms without broadening ordinary table access.
CREATE OR REPLACE FUNCTION public.copichat_admin_overview()
RETURNS TABLE(chat_users BIGINT, group_count BIGINT, private_chat_count BIGINT, message_count BIGINT)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.copichat_has_account() OR NOT public.copichat_is_admin() THEN
    RAISE EXCEPTION 'CopiChat app admin access required';
  END IF;
  RETURN QUERY
  SELECT
    (SELECT count(*) FROM public.copichat_accounts),
    (SELECT count(*) FROM public.copichat_rooms WHERE kind = 'group'),
    (SELECT count(*) FROM public.copichat_rooms WHERE kind = 'direct'),
    (SELECT count(*) FROM public.copichat_messages);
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
  ORDER BY m.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(_limit, 100), 1), 200);
END;
$$;

-- Returns the attachment path so the client can remove the private object
-- after the authorized message row has been deleted.
CREATE OR REPLACE FUNCTION public.copichat_delete_message(_message UUID)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  target_room UUID;
  target_kind TEXT;
  attachment_path TEXT;
BEGIN
  IF NOT public.copichat_has_account() THEN
    RAISE EXCEPTION 'An active CopiChat account is required';
  END IF;
  SELECT r.id, r.kind INTO target_room, target_kind
  FROM public.copichat_messages m
  JOIN public.copichat_rooms r ON r.id = m.room_id
  WHERE m.id = _message;
  IF target_room IS NULL THEN RAISE EXCEPTION 'Message not found'; END IF;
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

DROP POLICY IF EXISTS copichat_media_moderator_delete ON storage.objects;
CREATE POLICY copichat_media_moderator_delete ON storage.objects
  FOR DELETE TO authenticated USING (
    bucket_id = 'copichat-media'
    AND public.copichat_has_account()
    AND (
      public.copichat_is_admin()
      OR EXISTS (
        SELECT 1 FROM public.copichat_rooms r
        JOIN public.copichat_members m ON m.room_id = r.id
        WHERE r.id::TEXT = (storage.foldername(name))[1]
          AND r.kind = 'group'
          AND m.user_id = auth.uid()
          AND m.member_role IN ('owner', 'admin')
      )
    )
  );

REVOKE ALL ON FUNCTION public.copichat_admin_overview() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_admin_recent_messages(INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_delete_message(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_admin_overview() TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_admin_recent_messages(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_delete_message(UUID) TO authenticated;
