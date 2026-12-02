-- Expose only the latest KYC approval state to CopiChat. KYC documents and
-- review details remain private to the existing KYC workflow.
CREATE OR REPLACE FUNCTION public.copichat_user_is_verified(_chat_user UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT latest.status = 'approved'
    FROM public.copichat_accounts account
    JOIN LATERAL (
      SELECT verification.status
      FROM public.kyc_verifications verification
      WHERE verification.user_id = account.trade_user_id
      ORDER BY verification.submitted_at DESC, verification.id DESC
      LIMIT 1
    ) latest ON true
    WHERE account.user_id = _chat_user
  ), false);
$$;
REVOKE ALL ON FUNCTION public.copichat_user_is_verified(UUID) FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.copichat_list_users(TEXT);
CREATE FUNCTION public.copichat_list_users(_query TEXT DEFAULT '')
RETURNS TABLE(
  user_id UUID,
  display_name TEXT,
  chat_number TEXT,
  avatar_path TEXT,
  is_friend BOOLEAN,
  is_bot BOOLEAN,
  is_verified BOOLEAN
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p.user_id, p.nickname, p.chat_number, p.avatar_path,
    EXISTS (
      SELECT 1 FROM public.copichat_friend_requests f
      WHERE f.status = 'accepted'
        AND ((f.sender_id = auth.uid() AND f.recipient_id = p.user_id)
          OR (f.recipient_id = auth.uid() AND f.sender_id = p.user_id))
    ) AS is_friend,
    EXISTS (SELECT 1 FROM public.copichat_bots b WHERE b.user_id = p.user_id AND b.enabled) AS is_bot,
    public.copichat_user_is_verified(p.user_id) AS is_verified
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

DROP FUNCTION IF EXISTS public.copichat_get_room_members(UUID);
CREATE FUNCTION public.copichat_get_room_members(_room UUID)
RETURNS TABLE(
  user_id UUID,
  nickname TEXT,
  chat_number TEXT,
  avatar_path TEXT,
  member_role TEXT,
  joined_at TIMESTAMPTZ,
  is_verified BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.user_id, p.nickname, p.chat_number, p.avatar_path, m.member_role, m.joined_at,
    public.copichat_user_is_verified(m.user_id) AS is_verified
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

CREATE OR REPLACE FUNCTION public.copichat_get_my_verified_status()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.copichat_user_is_verified(auth.uid());
$$;
REVOKE ALL ON FUNCTION public.copichat_get_my_verified_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_get_my_verified_status() TO authenticated;
