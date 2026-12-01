-- Record assistant announcements to prevent repeats across hourly scheduler runs.
CREATE TABLE IF NOT EXISTS public.copichat_agent_signal_posts (
  signal_id UUID NOT NULL REFERENCES public.copy_trade_signals(id) ON DELETE CASCADE,
  room_id UUID NOT NULL REFERENCES public.copichat_rooms(id) ON DELETE CASCADE,
  message_id UUID REFERENCES public.copichat_messages(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(signal_id, room_id)
);

ALTER TABLE public.copichat_agent_signal_posts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.copichat_agent_signal_posts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.copichat_agent_signal_posts TO service_role;
