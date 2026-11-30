-- Per-user room read markers and unread totals for the chat list.
CREATE TABLE IF NOT EXISTS public.copichat_room_reads (
  room_id UUID NOT NULL REFERENCES public.copichat_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.copichat_accounts(user_id) ON DELETE CASCADE,
  last_read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(room_id, user_id)
);

ALTER TABLE public.copichat_room_reads ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.copichat_room_reads TO authenticated;
GRANT ALL ON public.copichat_room_reads TO service_role;
DROP POLICY IF EXISTS copichat_room_reads_self ON public.copichat_room_reads;
CREATE POLICY copichat_room_reads_self ON public.copichat_room_reads
  FOR ALL TO authenticated USING (user_id = auth.uid() AND public.copichat_is_member(room_id))
  WITH CHECK (user_id = auth.uid() AND public.copichat_is_member(room_id));

CREATE OR REPLACE FUNCTION public.copichat_mark_room_read(_room UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.copichat_is_member(_room) THEN RAISE EXCEPTION 'You are not a member of this chat'; END IF;
  INSERT INTO public.copichat_room_reads(room_id, user_id, last_read_at)
  VALUES (_room, auth.uid(), now())
  ON CONFLICT (room_id, user_id) DO UPDATE SET last_read_at = EXCLUDED.last_read_at;
  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.copichat_get_unread_counts()
RETURNS TABLE(room_id UUID, unread_count BIGINT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT m.room_id, count(*)::BIGINT
  FROM public.copichat_messages m
  JOIN public.copichat_members membership
    ON membership.room_id = m.room_id AND membership.user_id = auth.uid()
  LEFT JOIN public.copichat_room_reads r
    ON r.room_id = m.room_id AND r.user_id = auth.uid()
  WHERE public.copichat_has_account()
    AND m.sender_id <> auth.uid()
    AND m.created_at > COALESCE(r.last_read_at, '-infinity'::TIMESTAMPTZ)
  GROUP BY m.room_id;
$$;

REVOKE ALL ON FUNCTION public.copichat_mark_room_read(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.copichat_get_unread_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_mark_room_read(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.copichat_get_unread_counts() TO authenticated;
