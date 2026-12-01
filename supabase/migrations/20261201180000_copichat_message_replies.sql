ALTER TABLE public.copichat_messages
  ADD COLUMN IF NOT EXISTS reply_to UUID
  REFERENCES public.copichat_messages(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS copichat_messages_reply_to_idx
  ON public.copichat_messages(reply_to)
  WHERE reply_to IS NOT NULL;

CREATE OR REPLACE FUNCTION public.copichat_validate_message_reply()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.reply_to IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.copichat_messages original
    WHERE original.id = NEW.reply_to
      AND original.room_id = NEW.room_id
      AND original.message_type = 'user'
  ) THEN
    RAISE EXCEPTION 'The message being replied to is not in this chat';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS copichat_validate_message_reply ON public.copichat_messages;
CREATE TRIGGER copichat_validate_message_reply
  BEFORE INSERT OR UPDATE OF reply_to, room_id ON public.copichat_messages
  FOR EACH ROW EXECUTE FUNCTION public.copichat_validate_message_reply();
