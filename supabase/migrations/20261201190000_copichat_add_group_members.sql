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
    SELECT 1
    FROM (SELECT DISTINCT unnest(COALESCE(_member_ids, '{}'::UUID[])) AS member_id) selected
    LEFT JOIN public.copichat_accounts account ON account.user_id = selected.member_id
    WHERE account.user_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Every selected person must have a CopiChat account';
  END IF;

  INSERT INTO public.copichat_members(room_id, user_id, member_role)
  SELECT _room, selected.member_id, 'member'
  FROM (SELECT DISTINCT unnest(COALESCE(_member_ids, '{}'::UUID[])) AS member_id) selected
  WHERE selected.member_id <> auth.uid()
  ON CONFLICT (room_id, user_id) DO NOTHING;
  GET DIAGNOSTICS added_count = ROW_COUNT;
  RETURN added_count;
END;
$$;

REVOKE ALL ON FUNCTION public.copichat_add_group_members(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copichat_add_group_members(UUID, UUID[]) TO authenticated;
