-- Room details are visible only to members of that room.
CREATE OR REPLACE FUNCTION public.copichat_get_room_members(_room UUID)
RETURNS TABLE(
  user_id UUID,
  nickname TEXT,
  chat_number TEXT,
  avatar_path TEXT,
  member_role TEXT,
  joined_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.user_id, p.nickname, p.chat_number, p.avatar_path, m.member_role, m.joined_at
  FROM public.copichat_members m
  JOIN public.copichat_profiles p ON p.user_id = m.user_id
  WHERE m.room_id = _room
    AND public.copichat_is_member(_room)
  ORDER BY
    CASE m.member_role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,
    p.nickname;
$$;

REVOKE ALL ON FUNCTION public.copichat_get_room_members(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_get_room_members(UUID) TO authenticated;
